import { AxiosError } from "axios"
import { AttendanceService } from "@/client"
import { getOfflineAccountId } from "./account"
import {
  getPendingScans,
  markFailed,
  markSynced,
  QUEUE_CHANGED_EVENT,
} from "./index"

export const SYNC_TAG = "sync-attendance"

declare global {
  interface ServiceWorkerRegistration {
    sync?: {
      register(tag: string): Promise<void>
    }
  }
}

/**
 * Resolves to the current registration only when one actually exists.
 *
 * `navigator.serviceWorker.ready` never resolves unless something has
 * registered a service worker; awaiting it directly hangs forever in
 * environments where nothing ever registers one (e.g. Vite dev, where
 * `vite-plugin-pwa`'s `devOptions.enabled` is `false`). `getRegistration()`
 * resolves immediately either way, so it is used as a cheap pre-check
 * before falling through to `ready` (which is still the correct way to
 * wait out the brief install/activate race in production).
 */
async function getExistingRegistration(): Promise<ServiceWorkerRegistration | null> {
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) {
    return null
  }
  try {
    const existing = await navigator.serviceWorker.getRegistration()
    if (!existing) return null
    return await navigator.serviceWorker.ready
  } catch {
    return null
  }
}

/**
 * True only when a service worker is registered, active, and controlling
 * this page — i.e. Background Sync / `SYNC_NOW` messaging can actually run.
 * `"serviceWorker" in navigator` alone is not enough: the API exists in
 * every modern browser regardless of whether anything is registered.
 */
export async function isServiceWorkerSyncActive(): Promise<boolean> {
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) {
    return false
  }
  if (!navigator.serviceWorker.controller) {
    return false
  }
  const registration = await getExistingRegistration()
  return Boolean(registration?.active)
}

export async function registerAttendanceSync(): Promise<boolean> {
  try {
    const registration = await getExistingRegistration()
    if (!registration) return false
    if (typeof registration.sync?.register === "function") {
      await registration.sync.register(SYNC_TAG)
      return true
    }
  } catch {
    // Background Sync is unavailable; the foreground fallback still syncs.
  }
  return false
}

/**
 * Posts the SYNC_NOW trigger to an active worker. Returns whether a worker
 * was actually available to receive it, so callers can fall back instead of
 * waiting on a message that will never come.
 */
export async function requestImmediateSync(): Promise<boolean> {
  try {
    const registration = await getExistingRegistration()
    if (!registration?.active) return false
    registration.active.postMessage({ type: "SYNC_NOW" })
    return true
  } catch {
    // Ignore; the queue stays pending until the next trigger.
  }
  return false
}

export interface SyncStatusInfo {
  needsRetry: boolean
  skipped: boolean
}

export function setupSyncStatusListener(handlers: {
  onSyncStart?: () => void
  onSyncEnd?: (info: SyncStatusInfo) => void
}): () => void {
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) {
    return () => {}
  }
  const onMessage = (event: MessageEvent) => {
    const data = event.data as
      | { type?: string; needsRetry?: boolean; skipped?: boolean }
      | undefined
    if (data?.type === "PWA_SYNC_START") {
      handlers.onSyncStart?.()
    } else if (data?.type === "PWA_SYNC_END") {
      handlers.onSyncEnd?.({
        needsRetry: Boolean(data.needsRetry),
        skipped: Boolean(data.skipped),
      })
    }
  }
  navigator.serviceWorker.addEventListener("message", onMessage)
  return () => navigator.serviceWorker.removeEventListener("message", onMessage)
}

export function setupSyncMessageHandlers(): void {
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator))
    return
  navigator.serviceWorker.addEventListener("message", (event: MessageEvent) => {
    const data = event.data as { type?: string } | undefined
    if (data?.type !== "PWA_SYNC_GET_TOKEN") return
    const port = event.ports?.[0]
    if (!port) return
    const token = localStorage.getItem("access_token") ?? ""
    void getOfflineAccountId(token).then((accountId) => {
      const sessionUnchanged = localStorage.getItem("access_token") === token
      port.postMessage({
        type: "PWA_SYNC_TOKEN",
        token: sessionUnchanged ? token : "",
        accountId: sessionUnchanged ? accountId : null,
        apiBase: import.meta.env.VITE_API_URL ?? "",
      })
    })
  })
}

// ---------------------------------------------------------------------------
// Foreground sync fallback
//
// Used when no service worker is available to run background sync (Vite
// dev / LAN-phone development). Operates on the exact same `attendanceQueue`
// IndexedDB store as `public/sw-sync.js` and applies the same per-record
// outcome rules, so the queue ends up in an identical state regardless of
// which mechanism processed it. It does not create a second queue and does
// not duplicate attendance records.
// ---------------------------------------------------------------------------

export interface ForegroundSyncResult {
  /** Number of records that were pending at the start of this run. */
  processedCount: number
  /** Number of those records now synced (including 409 duplicates). */
  syncedCount: number
  /** How many of those the server already had (409 "Already Recorded"); they are in `syncedCount` too. */
  duplicateCount: number
  /** True if any record failed in a way worth a user-visible retry hint. */
  needsRetry: boolean
  /** True if any record could not sync because of a missing/expired token. */
  authRequired: boolean
}

type RecordOutcome =
  | "synced"
  | "duplicate"
  | "unauthorized"
  | "failed"
  | "retry"

let foregroundSyncPromise: Promise<ForegroundSyncResult> | null = null

/**
 * Flushes the pending attendance queue directly from page context.
 *
 * Safe to call repeatedly and from multiple UI triggers at once: concurrent
 * calls share a single in-memory lock (`foregroundSyncPromise`) so two
 * "Sync now" clicks - or a click racing the automatic online-trigger in
 * `main.tsx` - can never start two overlapping foreground loops and never
 * process the same queue record twice.
 */
export function runForegroundSync(): Promise<ForegroundSyncResult> {
  if (foregroundSyncPromise) {
    return foregroundSyncPromise
  }
  const run = executeForegroundSync().finally(() => {
    foregroundSyncPromise = null
  })
  foregroundSyncPromise = run
  return run
}

async function executeForegroundSync(): Promise<ForegroundSyncResult> {
  const accountId = await getOfflineAccountId()
  const allPending = await getPendingScans()
  // Never submit legacy or another account's records using this session.
  // Legacy records remain intact for recovery instead of being reassigned.
  const pending = accountId
    ? allPending.filter((record) => record.account_id === accountId)
    : []
  let syncedCount = 0
  let duplicateCount = 0
  let needsRetry = false
  let authRequired = false

  // getPendingScans() already returns records sorted FIFO by created_at
  // (falling back to id), so processing them in order here is deterministic.
  for (const record of pending) {
    const outcome = await syncOneQueuedRecord(record)
    if (outcome === "synced" || outcome === "duplicate") syncedCount += 1
    if (outcome === "duplicate") duplicateCount += 1
    if (outcome === "retry") needsRetry = true
    if (outcome === "unauthorized") authRequired = true
  }

  if (pending.length > 0 && typeof window !== "undefined") {
    window.dispatchEvent(new Event(QUEUE_CHANGED_EVENT))
  }

  return {
    processedCount: pending.length,
    syncedCount,
    duplicateCount,
    needsRetry,
    authRequired: authRequired || (allPending.length > 0 && !accountId),
  }
}

function isDuplicateAttendanceConflict(detail: string | undefined): boolean {
  if (!detail) return false
  return (
    /^Already (Recorded|Completed)\s*-/i.test(detail) ||
    /^Already recorded for this attendee\./i.test(detail) ||
    /^Attendance already recorded for this session\.?$/i.test(detail) ||
    /^Attendance already completed\.?$/i.test(detail)
  )
}

async function syncOneQueuedRecord(
  record: Awaited<ReturnType<typeof getPendingScans>>[number],
): Promise<RecordOutcome> {
  // The scan time keeps a delayed sync in the session it was made in.
  const headers = {
    "X-Scanned-At": record.client_timestamp,
    ...(record.attendance_session_id
      ? { "X-Attendance-Session-ID": record.attendance_session_id }
      : {}),
  }
  try {
    const response =
      record.scan_method === "manual"
        ? await AttendanceService.scanAttendanceManual({
            body: {
              event_id: record.event_id,
              attendee_id: record.attendee_id ?? "",
              scan_method: "manual",
            },
            headers,
          })
        : await AttendanceService.scanAttendance({
            body: {
              event_id: record.event_id,
              credential_value: record.credential_value,
              scan_method: record.scan_method,
            },
            headers,
          })
    const serverTimestamp =
      response.data?.attendance?.time_in ??
      response.data?.attendance?.time_out ??
      response.data?.attendance?.created_at ??
      undefined
    await markSynced(record.id, {
      serverTimestamp: serverTimestamp ?? undefined,
    })
    return "synced"
  } catch (error) {
    if (
      !(error instanceof AxiosError) ||
      error.response?.status === undefined
    ) {
      await markFailed(record.id, "network-error", "RETRY")
      return "retry"
    }
    const httpStatus = error.response.status
    const responseBody = error.response?.data as
      | { detail?: unknown }
      | string
      | undefined
    const detail =
      typeof responseBody === "string"
        ? responseBody
        : typeof responseBody?.detail === "string"
          ? responseBody.detail
          : undefined
    if (httpStatus === 409 && isDuplicateAttendanceConflict(detail)) {
      await markSynced(record.id, { syncStatus: "DUPLICATE" })
      return "duplicate"
    }
    if (httpStatus === 401) return "unauthorized"
    await markFailed(
      record.id,
      `http-${httpStatus}`,
      httpStatus >= 500 ? "RETRY" : "REJECTED",
      detail,
    )
    return httpStatus >= 500 ? "retry" : "failed"
  }
}

export interface SyncNowResult {
  mechanism: "service-worker" | "foreground"
  authRequired: boolean
  needsRetry: boolean
  /** Foreground sync only: scans the server already had. The service worker does not report this; the Recent scans list shows "Already recorded". */
  duplicateCount?: number
}

/** Plain sentence for the officer, or null when there is nothing to say. */
export function duplicateScansMessage(count?: number): string | null {
  if (!count) return null
  return count === 1
    ? "1 scan was already recorded on the server, so it was not added again"
    : `${count} scans were already recorded on the server, so they were not added again`
}

/**
 * Single entry point for a manual "Sync now" trigger (or any other
 * on-demand sync request). Selects the correct mechanism:
 *
 *  - If a service worker is actually registered, active, and controlling
 *    the page, this uses the existing production Background Sync /
 *    `SYNC_NOW` messaging path unchanged. Completion is still reported
 *    asynchronously via the `PWA_SYNC_END` message (see
 *    `setupSyncStatusListener`) exactly as before this change.
 *  - Otherwise (no active service worker - e.g. Vite dev / LAN-phone
 *    development) it runs the foreground fallback and awaits its actual
 *    completion, so callers never need a fixed timeout to know when the
 *    sync operation is done.
 */
export async function syncNow(): Promise<SyncNowResult> {
  if (await isServiceWorkerSyncActive()) {
    await registerAttendanceSync()
    const delivered = await requestImmediateSync()
    if (delivered) {
      return {
        mechanism: "service-worker",
        authRequired: false,
        needsRetry: false,
      }
    }
    // The worker stopped controlling the page between the check above and
    // now (e.g. an update just took over) - fall back rather than leave
    // the caller waiting on a message that will never arrive.
  }
  const result = await runForegroundSync()
  return {
    mechanism: "foreground",
    authRequired: result.authRequired,
    needsRetry: result.needsRetry,
    duplicateCount: result.duplicateCount,
  }
}
