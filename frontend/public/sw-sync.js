/**
 * Attendance background-sync handler (classic script, loaded by the generated
 * workbox service worker via `importScripts`).
 *
 * Responsibilities:
 *  - Process the offline attendance queue (`attendance-offline` IndexedDB,
 *    store `attendanceQueue`) in creation order.
 *  - Ask an open page for the auth token via postMessage/MessageChannel; the
 *    token is never mirrored into IndexedDB.
 *  - POST each pending record to `/api/v1/attendance/scan` and record the
 *    outcome in the queue.
 *
 * Triggers:
 *  - The browser `sync` event (tag `sync-attendance`).
 *  - A `{ type: "SYNC_NOW" }` message from the page (used as the flush trigger
 *    when Background Sync is unavailable, e.g. Safari).
 */

const SYNC_TAG = "sync-attendance"
const QUEUE_DB_NAME = "attendance-offline"
const QUEUE_DB_VERSION = 4

const TOKEN_TIMEOUT_MS = 3000

// Remove API response caches created by older service-worker versions. These
// caches were shared across accounts and could retain role-specific data.
self.addEventListener("activate", (event) => {
  event.waitUntil(
    Promise.all([
      caches.delete("events-cache"),
      caches.delete("students-cache"),
      caches.delete("credentials-cache"),
    ]),
  )
})

let syncRunning = false
const inFlightRecords = new Set()

self.addEventListener("sync", (event) => {
  if (event.tag !== SYNC_TAG) return
  event.waitUntil(
    runAttendanceSync().then((result) => {
      if (result.needsRetry) {
        // Rejecting lets the browser schedule its own backoff retry.
        throw new Error("attendance-sync-retry")
      }
    }),
  )
})

self.addEventListener("message", (event) => {
  const data = event.data || {}
  if (data.type !== "SYNC_NOW") return
  event.waitUntil(runAttendanceSync().catch(() => undefined))
})

async function runAttendanceSync() {
  if (syncRunning) return { skipped: true, needsRetry: false }
  syncRunning = true
  try {
    const auth = await requestAuthFromClients()
    if (!auth?.token || !auth?.accountId) {
      return { skipped: true, needsRetry: false }
    }
    broadcastToClients({ type: "PWA_SYNC_START" })
    const result = await flushPendingScans(
      auth.token,
      auth.apiBase,
      auth.accountId,
    )
    console.log(
      `[sw-sync] flushed attendance queue in creation order ` +
        `(needsRetry=${result.needsRetry})`,
    )
    broadcastToClients({
      type: "PWA_SYNC_END",
      needsRetry: result.needsRetry,
      skipped: result.skipped,
    })
    return result
  } finally {
    syncRunning = false
  }
}

function broadcastToClients(message) {
  if (!self.clients) return
  self.clients
    .matchAll({ type: "window", includeUncontrolled: true })
    .then((clients) => {
      for (const client of clients) {
        try {
          client.postMessage(message)
        } catch (_error) {
          // Ignore; the client may have disconnected.
        }
      }
    })
    .catch(() => undefined)
}

async function flushPendingScans(token, apiBase, accountId) {
  const db = await openQueueDB()
  let needsRetry = false
  try {
    const pending = await getPendingRecords(db, accountId)
    for (const record of pending) {
      if (inFlightRecords.has(record.id)) continue
      inFlightRecords.add(record.id)
      try {
        const outcome = await syncRecord(db, token, apiBase, record)
        if (outcome === "retry") needsRetry = true
      } finally {
        inFlightRecords.delete(record.id)
      }
    }
    return { skipped: false, needsRetry }
  } finally {
    db.close()
  }
}

function getPendingRecords(db, accountId) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction("attendanceQueue", "readonly")
    const store = tx.objectStore("attendanceQueue")
    const request = store.getAll()
    request.onsuccess = () => {
      // Missing account_id identifies legacy records. Keep them queued, but
      // never submit them under an account that did not create them.
      const records = (request.result || []).filter(
        (record) => !record.synced && record.account_id === accountId,
      )
      records.sort((a, b) => {
        const byCreated =
          a.created_at < b.created_at ? -1 : a.created_at > b.created_at ? 1 : 0
        return byCreated !== 0
          ? byCreated
          : a.id < b.id
            ? -1
            : a.id > b.id
              ? 1
              : 0
      })
      resolve(records)
    }
    request.onerror = () => reject(request.error)
  })
}

async function syncRecord(db, token, apiBase, record) {
  const url =
    record.scan_method === "manual"
      ? `${apiBase}/api/v1/attendance/scan-manual`
      : `${apiBase}/api/v1/attendance/scan`
  const now = () => new Date().toISOString()
  const headers = {
    "Content-Type": "application/json",
    Authorization: `Bearer ${token}`,
  }
  if (record.attendance_session_id)
    headers["X-Attendance-Session-ID"] = record.attendance_session_id
  // The scan time keeps a delayed sync in the session it was made in.
  if (record.client_timestamp) headers["X-Scanned-At"] = record.client_timestamp

  let response
  try {
    const body =
      record.scan_method === "manual"
        ? {
            event_id: record.event_id,
            attendee_id: record.attendee_id,
            scan_method: "manual",
          }
        : {
            event_id: record.event_id,
            credential_value: record.credential_value,
            scan_method: record.scan_method,
          }
    response = await fetch(url, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
    })
  } catch (_error) {
    await markRecord(db, record.id, {
      sync_status: "RETRY",
      retry_count: record.retry_count + 1,
      last_error: "network-error",
      last_retry_at: now(),
    })
    return "retry"
  }

  const status = response.status
  if (status >= 200 && status < 300) {
    await markRecord(db, record.id, {
      sync_status: "SYNCED",
      synced: true,
      synced_at: now(),
      synced_at_server: now(),
      retry_count: 0,
      last_error: undefined,
      last_error_detail: undefined,
      last_retry_at: undefined,
    })
    return "synced"
  }

  let errorDetail
  try {
    const responseText = await response.text()
    if (responseText) {
      try {
        const responseBody = JSON.parse(responseText)
        if (typeof responseBody?.detail === "string") {
          errorDetail = responseBody.detail
        } else {
          errorDetail = responseText
        }
      } catch (_error) {
        errorDetail = responseText
      }
    }
  } catch (_error) {
    // Keep the HTTP status even if the response body cannot be read.
  }

  if (status === 409 && isDuplicateAttendanceConflict(errorDetail)) {
    await markRecord(db, record.id, {
      sync_status: "DUPLICATE",
      synced: true,
      synced_at: now(),
      synced_at_server: now(),
      retry_count: 0,
      last_error: undefined,
      last_error_detail: undefined,
      last_retry_at: undefined,
    })
    return "duplicate"
  }
  if (status === 401) return "unauthorized"

  await markRecord(db, record.id, {
    sync_status: status >= 500 ? "RETRY" : "REJECTED",
    retry_count: record.retry_count + 1,
    last_error: `http-${status}`,
    last_error_detail: errorDetail?.slice(0, 500),
    last_retry_at: now(),
  })
  return status >= 500 ? "retry" : "failed"
}

function isDuplicateAttendanceConflict(detail) {
  if (typeof detail !== "string") return false
  return (
    /^Already (Recorded|Completed)\s*-/i.test(detail) ||
    /^Already recorded for this attendee\./i.test(detail) ||
    /^Attendance already recorded for this session\.?$/i.test(detail) ||
    /^Attendance already completed\.?$/i.test(detail)
  )
}

function markRecord(db, id, patch) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction("attendanceQueue", "readwrite")
    const store = tx.objectStore("attendanceQueue")
    const getRequest = store.get(id)
    getRequest.onsuccess = () => {
      const record = getRequest.result
      if (!record) {
        resolve()
        return
      }
      store.put({ ...record, ...patch })
    }
    getRequest.onerror = () => {
      tx.abort()
      reject(getRequest.error)
    }
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
  })
}

function openQueueDB() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(QUEUE_DB_NAME, QUEUE_DB_VERSION)
    request.onupgradeneeded = () => {
      const db = request.result
      if (!db.objectStoreNames.contains("attendanceQueue")) {
        const store = db.createObjectStore("attendanceQueue", { keyPath: "id" })
        store.createIndex("by-synced-created", ["synced", "created_at"])
        store.createIndex("by-synced", "synced")
      }
      if (!db.objectStoreNames.contains("rosters")) {
        db.createObjectStore("rosters", { keyPath: "event_id" })
      }
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

function requestAuthFromClients() {
  return new Promise((resolve) => {
    if (!self.clients) {
      resolve(null)
      return
    }
    self.clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then((clients) => {
        if (!clients || clients.length === 0) {
          resolve(null)
          return
        }
        let settled = false
        const timer = setTimeout(() => {
          if (!settled) resolve(null)
        }, TOKEN_TIMEOUT_MS)
        for (const client of clients) {
          const channel = new MessageChannel()
          channel.port1.onmessage = (event) => {
            if (settled) return
            const data = event.data || {}
            if (
              data.type === "PWA_SYNC_TOKEN" &&
              data.token &&
              data.accountId
            ) {
              settled = true
              clearTimeout(timer)
              resolve({
                token: data.token || "",
                accountId: data.accountId || "",
                apiBase: data.apiBase || "",
              })
            }
          }
          try {
            client.postMessage({ type: "PWA_SYNC_GET_TOKEN" }, [channel.port2])
          } catch (_error) {
            // Try the next client.
          }
        }
      })
      .catch(() => resolve(null))
  })
}
