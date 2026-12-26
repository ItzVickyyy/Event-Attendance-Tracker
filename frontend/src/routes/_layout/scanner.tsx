import { useMutation, useQuery } from "@tanstack/react-query"
import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router"
import type { Html5Qrcode } from "html5-qrcode"
import {
  Camera,
  CameraOff,
  CheckCircle,
  CloudUpload,
  Download,
  Loader2,
  RefreshCw,
  Search,
  TriangleAlert,
  Users,
  Wifi,
  WifiOff,
  XCircle,
} from "lucide-react"
import { useCallback, useEffect, useRef, useState } from "react"
import { toast } from "sonner"
import {
  type AttendancePublic,
  AttendanceService,
  AttendeesService,
  EventsService,
  type StudentPublic,
  StudentsService,
  UsersService,
} from "@/client"
import { attendanceLabel } from "@/components/Attendance/attendanceLabel"
import { statusTone } from "@/components/Common/statusStyles"
import { formatTime } from "@/components/Events/eventFormat"
import { RecentScans } from "@/components/Scanner/RecentScans"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { LoadingButton } from "@/components/ui/loading-button"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import type { QueuedScanRecord, RosterEntryRecord, RosterRecord } from "@/data"
import {
  enqueueScan,
  getAllQueuedScans,
  getOtherAccountPendingCount,
  getRoster,
  getUnassignedPendingScans,
  putRoster,
  QUEUE_CHANGED_EVENT,
  ROSTER_CHANGED_EVENT,
} from "@/data"
import { getOfflineAccountId, rememberOfflineAccount } from "@/data/account"
import {
  type AttendanceSession,
  getActiveAttendanceSession,
} from "@/data/attendanceSessions"
import {
  findByCredential,
  scanOutcome,
  searchRoster,
  TIME_OUT_GAP_MINUTES,
} from "@/data/scanResult"
import {
  duplicateScansMessage,
  setupSyncStatusListener,
  syncNow,
} from "@/data/sync"
import { extractNfcCredential } from "@/lib/nfcCredential"

function getSessionLabel(
  sessionType?: AttendanceSession["session_type"],
  sessionName?: string,
): string {
  if (sessionType === "TIME_IN") return "TIME-IN"
  if (sessionType === "TIME_OUT") return "TIME-OUT"
  return sessionName?.trim() || "ATTENDANCE"
}

type ResultType = "in" | "late" | "out" | "duplicate" | "unverified" | "error"

const RESULT_STYLE: Record<ResultType, { badge: string; card: string }> = {
  in: { badge: "bg-green-600", card: "border-green-600 bg-green-500/15" },
  late: { badge: "bg-amber-600", card: "border-amber-500 bg-amber-500/15" },
  out: { badge: "bg-green-600", card: "border-green-600 bg-green-500/15" },
  duplicate: { badge: "bg-blue-600", card: "border-blue-500 bg-blue-500/15" },
  unverified: {
    badge: "bg-yellow-600",
    card: "border-yellow-500 bg-yellow-500/15",
  },
  error: {
    badge: "bg-destructive",
    card: "border-destructive bg-destructive/15",
  },
}

const RESULT_LABEL: Record<ResultType, string> = {
  in: "IN",
  late: "IN · LATE",
  out: "TIME-OUT",
  duplicate: "ALREADY IN",
  unverified: "NOT CHECKED",
  error: "NOT ACCEPTED",
}

function formatClockTime(value: string): string {
  const zoned = /(Z|[+-]\d\d:?\d\d)$/.test(value) ? value : `${value}Z`
  return new Date(zoned).toLocaleTimeString([], {
    hour: "numeric",
    minute: "2-digit",
  })
}

const LAST_EVENT_KEY = "eat.scanner.lastEventId"

export const Route = createFileRoute("/_layout/scanner")({
  validateSearch: (search: Record<string, unknown>) => ({
    event_id: (search.event_id as string) || undefined,
  }),
  component: Scanner,
  beforeLoad: async () => {
    const sessionToken = localStorage.getItem("access_token") ?? ""
    const { data: user } = await UsersService.readUserMe().catch(() => ({
      data: null,
    }))
    if (
      user &&
      sessionToken &&
      localStorage.getItem("access_token") === sessionToken
    ) {
      await rememberOfflineAccount(user.id, sessionToken)
    }
    if (
      !user ||
      (!user.is_superuser &&
        user.role !== "admin" &&
        user.role !== "super_admin" &&
        !user.can_scan)
    ) {
      throw redirect({ to: "/" })
    }
  },
  head: () => ({
    meta: [
      {
        title: "Scanner - Event Attendance Tracker",
      },
    ],
  }),
})

function useSyncStatus(eventId?: string) {
  const [online, setOnline] = useState(() => navigator.onLine)
  const [pendingScans, setPendingScans] = useState<QueuedScanRecord[]>([])
  const [eventScans, setEventScans] = useState<QueuedScanRecord[]>([])
  const [unassignedPendingCount, setUnassignedPendingCount] = useState(0)
  const [otherAccountPendingCount, setOtherAccountPendingCount] = useState(0)
  const [isSyncing, setIsSyncing] = useState(false)
  const [roster, setRoster] = useState<RosterRecord | null>(null)
  const [isDownloadingRoster, setIsDownloadingRoster] = useState(false)
  const [activeSession, setActiveSession] = useState<AttendanceSession | null>(
    null,
  )

  const reload = useCallback(async () => {
    try {
      const accountId = await getOfflineAccountId()
      const [queued, unassigned, otherAccountCount] = await Promise.all([
        getAllQueuedScans(),
        getUnassignedPendingScans(),
        getOtherAccountPendingCount(),
      ])
      setPendingScans(
        accountId
          ? queued.filter(
              (record) => !record.synced && record.account_id === accountId,
            )
          : [],
      )
      setEventScans(
        eventId
          ? queued
              .filter((record) => record.event_id === eventId)
              .sort((a, b) => b.created_at.localeCompare(a.created_at))
          : [],
      )
      setUnassignedPendingCount(unassigned.length)
      setOtherAccountPendingCount(otherAccountCount)
    } catch {
      setPendingScans([])
      setEventScans([])
      setUnassignedPendingCount(0)
      setOtherAccountPendingCount(0)
    }
  }, [eventId])

  const reloadRoster = useCallback(async () => {
    if (!eventId) {
      setRoster(null)
      return
    }
    try {
      setRoster((await getRoster(eventId)) ?? null)
    } catch {
      setRoster(null)
    }
  }, [eventId])

  const reloadActiveSession = useCallback(async () => {
    if (!eventId) {
      setActiveSession(null)
      return
    }
    setActiveSession(await getActiveAttendanceSession(eventId))
  }, [eventId])

  useEffect(() => {
    const handleOnline = () => {
      setOnline(true)
      void reload()
      void reloadActiveSession()
    }
    const handleOffline = () => setOnline(false)
    const handleQueueChanged = () => void reload()
    const handleRosterChanged = () => void reloadRoster()
    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        void reload()
        void reloadRoster()
        void reloadActiveSession()
      }
    }
    const unsubscribe = setupSyncStatusListener({
      onSyncStart: () => setIsSyncing(true),
      onSyncEnd: () => {
        setIsSyncing(false)
        void reload()
      },
    })
    window.addEventListener("online", handleOnline)
    window.addEventListener("offline", handleOffline)
    window.addEventListener(QUEUE_CHANGED_EVENT, handleQueueChanged)
    window.addEventListener(ROSTER_CHANGED_EVENT, handleRosterChanged)
    document.addEventListener("visibilitychange", handleVisibility)
    void reload()
    void reloadRoster()
    void reloadActiveSession()
    // Session state does not need a network request every three seconds.
    // The visibility handler above refreshes immediately when the user returns.
    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") void reloadActiveSession()
    }, 10000)
    return () => {
      window.clearInterval(interval)
      window.removeEventListener("online", handleOnline)
      window.removeEventListener("offline", handleOffline)
      window.removeEventListener(QUEUE_CHANGED_EVENT, handleQueueChanged)
      window.removeEventListener(ROSTER_CHANGED_EVENT, handleRosterChanged)
      document.removeEventListener("visibilitychange", handleVisibility)
      unsubscribe()
    }
  }, [reload, reloadRoster, reloadActiveSession])

  const retrySync = useCallback(async () => {
    setIsSyncing(true)
    try {
      const result = await syncNow()
      if (result.mechanism === "foreground") {
        setIsSyncing(false)
        await reload()
        if (result.authRequired)
          toast.error("Sign in again to sync pending scans")
        else if (result.needsRetry) toast.error("Some scans failed to sync")
        const duplicates = duplicateScansMessage(result.duplicateCount)
        if (duplicates) toast.info(duplicates)
      }
    } catch {
      setIsSyncing(false)
      await reload()
      toast.error("Failed to sync pending scans")
    }
  }, [reload])

  const downloadRoster = useCallback(async () => {
    if (!eventId) return
    setIsDownloadingRoster(true)
    try {
      await fetchRoster(eventId, activeSession?.id)
      toast.success("Roster downloaded for offline scanning")
    } catch {
      toast.error("Failed to download roster")
    } finally {
      setIsDownloadingRoster(false)
    }
  }, [eventId, activeSession?.id])

  // The list saves itself when the scanner opens, when the session changes and
  // every minute after, so other phones' scans show as "Already in".
  const activeSessionId = activeSession?.id
  useEffect(() => {
    if (!eventId || !online) return
    const refresh = () => {
      if (document.visibilityState === "visible")
        void fetchRoster(eventId, activeSessionId).catch(() => {})
    }
    refresh()
    const interval = window.setInterval(refresh, 60000)
    return () => window.clearInterval(interval)
  }, [eventId, online, activeSessionId])

  return {
    online,
    pendingScans,
    eventScans,
    unassignedPendingCount,
    otherAccountPendingCount,
    isSyncing,
    retrySync,
    roster,
    isDownloadingRoster,
    downloadRoster,
    activeSession,
  }
}

// So a slow earlier download never replaces a newer one.
let rosterRequests = 0
let rosterSaved = 0

async function fetchRoster(
  eventId: string,
  attendanceSessionId?: string,
): Promise<RosterRecord> {
  // Taken before the request: anything uploaded later is not in the answer.
  const downloadedAt = new Date().toISOString()
  const request = ++rosterRequests
  const result = await EventsService.readEventRoster({
    path: { event_id: eventId },
    query: { attendance_session_id: attendanceSessionId },
  })
  const entries = (result.data?.data ?? []).map((entry) => ({
    event_id: entry.event_id,
    attendee_id: entry.attendee_id,
    registration_status: entry.registration_status,
    person_name: entry.person_name,
    student_number: entry.student_number ?? undefined,
    attendance_status: entry.attendance_status,
    time_in: entry.time_in,
    time_out: entry.time_out,
    credentials: (entry.credentials ?? []).map((credential) => ({
      credential_type: credential.credential_type,
      credential_value: credential.credential_value,
      is_active: credential.is_active,
    })),
  }))
  const roster = {
    event_id: eventId,
    attendance_session_id: attendanceSessionId,
    entries,
    downloaded_at: downloadedAt,
    entry_count: entries.length,
    credential_count: entries.reduce(
      (total, entry) => total + entry.credentials.length,
      0,
    ),
  }
  if (request > rosterSaved) {
    rosterSaved = request
    await putRoster(roster)
  }
  return roster
}

async function exportLegacyAttendanceScans(): Promise<void> {
  const records = await getUnassignedPendingScans()
  if (records.length === 0) {
    toast.info("No unassigned pending scans to export")
    return
  }

  const payload = {
    export_type: "legacy-attendance-scans",
    exported_at: new Date().toISOString(),
    record_count: records.length,
    records,
  }
  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: "application/json",
  })
  const url = URL.createObjectURL(blob)
  const link = document.createElement("a")
  link.href = url
  link.download = `legacy-attendance-scans-${new Date().toISOString().slice(0, 10)}.json`
  document.body.appendChild(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  toast.success(
    "Legacy scans exported. Keep the file private and give it to the system administrator.",
  )
}

function SyncStatusCard({
  online,
  pendingScans,
  unassignedPendingCount,
  otherAccountPendingCount,
  isSyncing,
  onRetry,
  roster,
  isDownloadingRoster,
  onDownloadRoster,
  activeSession,
  eventId,
  className,
}: {
  className?: string
  online: boolean
  pendingScans: QueuedScanRecord[]
  unassignedPendingCount: number
  otherAccountPendingCount: number
  isSyncing: boolean
  onRetry: () => void
  roster: RosterRecord | null
  isDownloadingRoster: boolean
  onDownloadRoster: () => void
  activeSession: AttendanceSession | null
  eventId?: string
}) {
  const pendingCount = pendingScans.length
  const failedScans = pendingScans.filter((scan) => Boolean(scan.last_error))
  const failedCodes = [
    ...new Set(failedScans.map((scan) => scan.last_error).filter(Boolean)),
  ]

  return (
    <Card data-testid="sync-status" className={className}>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <RefreshCw className="h-4 w-4" />
          Sync Status
          {!online && (
            <Badge variant="outline">
              <WifiOff className="mr-1 h-3 w-3" />
              Offline
            </Badge>
          )}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        {otherAccountPendingCount > 0 && (
          <div className="rounded-md border p-3 text-sm" role="status">
            {otherAccountPendingCount} pending scan
            {otherAccountPendingCount === 1 ? " belongs" : "s belong"} to
            another account. They are left untouched. Sign in as that account to
            sync them.
          </div>
        )}
        {unassignedPendingCount > 0 && (
          <div
            className="rounded-md border border-amber-500/50 bg-amber-500/10 p-3 text-sm"
            role="alert"
          >
            {unassignedPendingCount} older pending scan
            {unassignedPendingCount === 1 ? " has" : "s have"} no saved account
            owner. They are preserved but will not sync automatically because
            doing so could record attendance under the wrong account. Do not
            clear this browser's site data. Export the records for administrator
            recovery before closing this browser.
            <div className="mt-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => void exportLegacyAttendanceScans()}
              >
                <Download className="mr-1 h-3 w-3" />
                Export legacy scans
              </Button>
            </div>
            <p className="mt-2 text-xs text-muted-foreground">
              The export contains attendance and credential data. Keep it
              private and share it only with the system administrator.
            </p>
          </div>
        )}
        {activeSession ? (
          <div className="flex items-center justify-between border-b pb-3 text-sm">
            <span className="text-muted-foreground">Active session</span>
            <span className="font-medium">
              {activeSession.name} ·{" "}
              {getSessionLabel(activeSession.session_type, activeSession.name)}
            </span>
          </div>
        ) : eventId ? (
          <div className="border-b pb-3 text-sm text-amber-600">
            No active attendance session
          </div>
        ) : null}

        {isSyncing ? (
          <div className="flex items-center gap-2 text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
            Syncing {pendingCount} pending scan{pendingCount === 1 ? "" : "s"}
            ...
          </div>
        ) : online && pendingCount === 0 ? (
          <div className="flex items-center gap-2 text-green-600">
            <CheckCircle className="h-4 w-4" />
            All synced
          </div>
        ) : online && pendingCount > 0 ? (
          <div className="flex items-center gap-2 text-amber-600">
            <CloudUpload className="h-4 w-4" />
            {pendingCount} pending sync
          </div>
        ) : !online && pendingCount > 0 ? (
          <div className="flex items-center gap-2 text-amber-600">
            <WifiOff className="h-4 w-4" />
            {pendingCount} queued locally - will sync when back online
          </div>
        ) : (
          <div className="flex items-center gap-2 text-muted-foreground">
            <WifiOff className="h-4 w-4" />
            No pending scans
          </div>
        )}

        {failedScans.length > 0 && (
          <div className="space-y-2 text-sm text-destructive">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <TriangleAlert className="h-4 w-4" />
                Some scans failed to sync
                {failedCodes.length > 0 ? ` (${failedCodes.join(", ")})` : ""}
              </div>
              <Button variant="outline" size="sm" onClick={onRetry}>
                <RefreshCw className="mr-1 h-3 w-3" />
                Retry
              </Button>
            </div>
            {failedScans.some((scan) => scan.last_error_detail) && (
              <div className="rounded-md border border-destructive/30 p-3 text-foreground">
                {failedScans
                  .filter((scan) => scan.last_error_detail)
                  .slice(0, 3)
                  .map((scan) => (
                    <p key={scan.id} className="break-words">
                      <span className="font-medium">{scan.last_error}:</span>{" "}
                      {scan.last_error_detail}
                    </p>
                  ))}
              </div>
            )}
          </div>
        )}

        {!isSyncing &&
          online &&
          pendingCount > 0 &&
          failedScans.length === 0 && (
            <div className="flex justify-end">
              <Button variant="outline" size="sm" onClick={onRetry}>
                <RefreshCw className="mr-1 h-3 w-3" />
                Sync now
              </Button>
            </div>
          )}

        {eventId && (
          <div className="flex items-center justify-between gap-2 border-t pt-3">
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Users className="h-4 w-4" />
              {roster
                ? `${roster.entry_count} attendees on offline roster`
                : "Roster not downloaded for this event"}
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={onDownloadRoster}
              disabled={!online || isDownloadingRoster}
            >
              <Download className="mr-1 h-3 w-3" />
              {isDownloadingRoster ? "Downloading..." : "Download roster"}
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  )
}

function Scanner() {
  const search = Route.useSearch()
  const navigate = useNavigate()
  const eventId = search.event_id
  const syncStatus = useSyncStatus(eventId)

  const { data: eventsResponse } = useQuery({
    queryKey: ["events"],
    queryFn: async () =>
      (await EventsService.readEvents({ query: { skip: 0, limit: 100 } })).data,
  })
  // Only open events can be scanned; keep the picked one so a link still shows it.
  const events = (eventsResponse?.data ?? []).filter(
    (e) => e.status === "open" || e.id === eventId,
  )

  const eventsLoaded = eventsResponse !== undefined
  const pickedEvent = (eventsResponse?.data ?? []).find((e) => e.id === eventId)

  // With no event in the link, reopen the last one used if it is still open,
  // otherwise pick the only open event. The choice is remembered on this device.
  useEffect(() => {
    if (eventId) {
      try {
        localStorage.setItem(LAST_EVENT_KEY, eventId)
      } catch {
        // Storage can be blocked; the picker still works.
      }
      return
    }
    if (!eventsLoaded) return
    const open = (eventsResponse?.data ?? []).filter((e) => e.status === "open")
    let remembered: string | null = null
    try {
      remembered = localStorage.getItem(LAST_EVENT_KEY)
    } catch {
      remembered = null
    }
    const pick =
      open.find((e) => e.id === remembered) ??
      (open.length === 1 ? open[0] : undefined)
    if (pick) {
      navigate({ to: "/scanner", search: { event_id: pick.id }, replace: true })
    }
  }, [eventId, eventsLoaded, eventsResponse, navigate])

  const [scanning, setScanning] = useState(false)
  const [nfcUid, setNfcUid] = useState("")
  const [nfcSupported, setNfcSupported] = useState(false)
  // Start unknown and read the browser's current NFC permission state below.
  // Do not trust a stale localStorage flag from an earlier browser session.
  const [permissionGranted, setPermissionGranted] = useState(false)
  const [permissionDenied, setPermissionDenied] = useState(false)
  const [manualSearch, setManualSearch] = useState("")
  const ndefRef = useRef<any>(null)
  const nfcHandlerRef = useRef<((event: any) => void) | null>(null)
  const nfcTimeoutRef = useRef<number | null>(null)
  const html5QrcodeRef = useRef<Html5Qrcode | null>(null)
  const [qrScanning, setQrScanning] = useState(false)
  const [qrSupported, setQrSupported] = useState(false)
  const [qrPermissionGranted, setQrPermissionGranted] = useState(false)
  const [lastScannedCredential, setLastScannedCredential] = useState<
    string | null
  >(null)
  const [lastScanTime, setLastScanTime] = useState<number>(0)
  const [lastResult, setLastResult] = useState<{
    type: ResultType
    message: string
    name?: string
    studentNumber?: string
    sessionType?: AttendanceSession["session_type"]
    sessionName?: string
    timestamp: string
  } | null>(null)

  useEffect(() => {
    let permissionStatus: PermissionStatus | null = null
    let cancelled = false
    const updatePermission = () => {
      if (!permissionStatus || cancelled) return
      const granted = permissionStatus.state === "granted"
      setPermissionGranted(granted)
      setPermissionDenied(permissionStatus.state === "denied")
    }

    if ("permissions" in navigator) {
      void navigator.permissions
        .query({ name: "nfc" as unknown as PermissionName })
        .then((status) => {
          if (cancelled) return
          permissionStatus = status
          updatePermission()
          status.addEventListener("change", updatePermission)
        })
        .catch(() => {
          // Some browsers expose Permissions API but not the NFC descriptor.
          // The scan button can still request permission when clicked.
        })
    }

    return () => {
      cancelled = true
      permissionStatus?.removeEventListener("change", updatePermission)
    }
  }, [])

  useEffect(() => {
    if (!lastResult) return
    const timer = window.setTimeout(() => setLastResult(null), 3500)
    return () => window.clearTimeout(timer)
  }, [lastResult])

  const stopNfcScanning = useCallback(() => {
    if (nfcTimeoutRef.current !== null) {
      window.clearTimeout(nfcTimeoutRef.current)
      nfcTimeoutRef.current = null
    }
    if (ndefRef.current && nfcHandlerRef.current) {
      ndefRef.current.removeEventListener("reading", nfcHandlerRef.current)
    }
    nfcHandlerRef.current = null
    ndefRef.current = null
    setScanning(false)
  }, [])

  const showResult = useCallback(
    (
      session: AttendanceSession,
      type: ResultType,
      message: string,
      entry?: { person_name?: string | null; student_number?: string | null },
    ) => {
      setLastResult({
        type,
        message,
        name: entry?.person_name ?? undefined,
        studentNumber: entry?.student_number ?? undefined,
        sessionType: session.session_type,
        sessionName: session.name,
        timestamp: new Date().toLocaleTimeString([], {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
        }),
      })
    },
    [],
  )

  // Shows the true result for someone on the saved list. Returns false when
  // nothing needs to be queued.
  const announce = useCallback(
    async (
      session: AttendanceSession,
      roster: RosterRecord,
      entry: RosterEntryRecord,
    ): Promise<boolean> => {
      const outcome = scanOutcome({
        entry,
        roster,
        scans: await getAllQueuedScans(),
        session,
        timeOutEvent: pickedEvent?.attendance_mode === "time_in_time_out",
      })
      if (outcome.kind === "already") {
        const time = outcome.time ? ` at ${formatClockTime(outcome.time)}` : ""
        const message = outcome.waiting
          ? "Already queued for this attendee"
          : outcome.timedOut
            ? "Already timed out"
            : `Already in${time}`
        showResult(session, "duplicate", message, entry)
        toast.info(message)
        return false
      }
      const message = {
        in: "On time",
        late: "Late",
        out: "Time-Out",
      }[outcome.kind]
      showResult(
        session,
        outcome.kind,
        navigator.onLine ? message : `${message} · waiting to upload`,
        entry,
      )
      return true
    },
    [pickedEvent?.attendance_mode, showResult],
  )

  const queueScan = useCallback(
    async (credentialValue: string, scanMethod: "nfc" | "qr") => {
      if (!eventId) {
        toast.error("Please select an event first")
        return
      }
      const activeSession = await getActiveAttendanceSession(eventId)
      if (!activeSession) {
        toast.error("No active attendance session")
        return
      }
      const accountId = await getOfflineAccountId()
      if (!accountId) {
        toast.error("Reconnect and verify your account before scanning")
        return
      }
      try {
        let roster = (await getRoster(eventId)) ?? null
        let entry = findByCredential(roster, credentialValue, scanMethod)
        // A card registered after the list was saved: fetch the list again.
        let listChecked = !navigator.onLine && roster !== null
        if (!entry && navigator.onLine) {
          const fresh = await fetchRoster(eventId, activeSession.id).catch(
            () => null,
          )
          if (fresh) {
            roster = fresh
            entry = findByCredential(fresh, credentialValue, scanMethod)
            listChecked = true
          }
        }
        if (!entry && listChecked) {
          showResult(
            activeSession,
            "error",
            "Card not on this event's list. Use Manual Search.",
          )
          toast.error("Card not on this event's list")
          return
        }
        if (roster && entry) {
          if (!(await announce(activeSession, roster, entry))) return
        }
        await enqueueScan({
          event_id: eventId,
          attendance_session_id: activeSession.id,
          credential_value: credentialValue,
          scan_method: scanMethod,
        })
        if (entry) {
          toast.success(`Scan queued - ${entry.person_name}`)
        } else {
          showResult(activeSession, "unverified", "Saved, not checked")
          toast.warning("Saved, not checked")
        }
      } catch {
        showResult(activeSession, "error", "Failed to queue scan")
        toast.error("Failed to queue scan")
      }
    },
    [eventId, announce, showResult],
  )

  const handleNfcLookup = useCallback(
    async (uid: string) => {
      await queueScan(uid, "nfc")
    },
    [queueScan],
  )

  const handleQrLookup = useCallback(
    async (credentialValue: string) => {
      await queueScan(credentialValue, "qr")
    },
    [queueScan],
  )

  const checkNfcSupport = useCallback(() => {
    const supported = "NDEFReader" in window
    setNfcSupported(supported)
    return supported
  }, [])

  const scanNfc = useCallback(async () => {
    if (!checkNfcSupport()) return
    if (!syncStatus.activeSession) {
      toast.error("Activate an attendance session before scanning")
      return
    }

    try {
      setScanning(true)
      const ndef = new (window as any).NDEFReader()
      await ndef.scan()
      setPermissionGranted(true)
      setPermissionDenied(false)

      const handleReading = (event: any) => {
        if (nfcTimeoutRef.current !== null) {
          window.clearTimeout(nfcTimeoutRef.current)
          nfcTimeoutRef.current = null
        }

        const credential = extractNfcCredential(event)
        if (!credential) {
          toast.error(
            "No credential found. Ensure the tag contains an NDEF text record or exposes a serial number.",
          )
          ndef.removeEventListener("reading", handleReading)
          nfcHandlerRef.current = null
          ndefRef.current = null
          setScanning(false)
          return
        }
        setNfcUid(credential)
        ndef.removeEventListener("reading", handleReading)
        nfcHandlerRef.current = null
        ndefRef.current = null
        setScanning(false)
        handleNfcLookup(credential)
      }

      ndef.addEventListener("reading", handleReading)
      ndefRef.current = ndef
      nfcHandlerRef.current = handleReading

      nfcTimeoutRef.current = window.setTimeout(() => {
        ndef.removeEventListener("reading", handleReading)
        nfcHandlerRef.current = null
        ndefRef.current = null
        nfcTimeoutRef.current = null
        setScanning(false)
        toast.error("Scan timeout. Please try again.")
      }, 30000)
    } catch (error) {
      if (nfcTimeoutRef.current !== null) {
        window.clearTimeout(nfcTimeoutRef.current)
        nfcTimeoutRef.current = null
      }
      setScanning(false)
      ndefRef.current = null
      if (error instanceof Error) {
        if (error.name === "NotAllowedError") {
          toast.error(
            "NFC permission denied. Please allow NFC access in browser settings.",
          )
          setPermissionGranted(false)
          setPermissionDenied(true)
        } else {
          toast.error(`NFC error: ${error.message}`)
        }
      }
    }
  }, [checkNfcSupport, handleNfcLookup, syncStatus.activeSession])

  useEffect(() => {
    return () => {
      if (nfcTimeoutRef.current !== null)
        window.clearTimeout(nfcTimeoutRef.current)
      if (ndefRef.current && nfcHandlerRef.current) {
        ndefRef.current.removeEventListener("reading", nfcHandlerRef.current)
      }
      if (html5QrcodeRef.current) {
        html5QrcodeRef.current.stop().catch(() => {})
        html5QrcodeRef.current = null
      }
    }
  }, [])

  const checkQrSupport = useCallback(() => {
    const supported = Boolean(navigator.mediaDevices?.getUserMedia)
    setQrSupported(supported)
    return supported
  }, [])

  useEffect(() => {
    checkNfcSupport()
    checkQrSupport()
  }, [checkNfcSupport, checkQrSupport])

  const scanQr = useCallback(async () => {
    if (!checkQrSupport()) return
    if (!syncStatus.activeSession) {
      toast.error("Activate an attendance session before scanning")
      return
    }

    try {
      setQrScanning(true)
      const { Html5Qrcode } = await import("html5-qrcode")
      const html5Qrcode = new Html5Qrcode("qr-reader")
      html5QrcodeRef.current = html5Qrcode

      await html5Qrcode.start(
        { facingMode: "environment" },
        {
          fps: 10,
          qrbox: { width: 250, height: 250 },
        },
        async (decodedText, _decodedResult) => {
          // Prevent duplicate scans within 2 seconds
          const now = Date.now()
          if (
            decodedText === lastScannedCredential &&
            now - lastScanTime < 2000
          ) {
            return
          }
          setLastScannedCredential(decodedText)
          setLastScanTime(now)

          html5Qrcode.stop().catch(() => {})
          html5QrcodeRef.current = null
          setQrScanning(false)
          setQrPermissionGranted(true)
          handleQrLookup(decodedText)
        },
        (_errorMessage) => {
          // Ignore scan errors (no QR code in frame)
        },
      )
      setQrPermissionGranted(true)
    } catch (error) {
      setQrScanning(false)
      if (error instanceof Error) {
        if (
          error.name === "NotAllowedError" ||
          error.message.includes("permission")
        ) {
          toast.error(
            "Camera permission denied. Please allow camera access in browser settings.",
          )
          setQrPermissionGranted(false)
        } else {
          toast.error(`QR scan error: ${error.message}`)
        }
      }
    }
  }, [
    checkQrSupport,
    lastScannedCredential,
    lastScanTime,
    handleQrLookup,
    syncStatus.activeSession,
  ])

  const stopQrScanning = useCallback(() => {
    if (html5QrcodeRef.current) {
      html5QrcodeRef.current.stop().catch(() => {})
      html5QrcodeRef.current = null
      setQrScanning(false)
    }
  }, [])

  const manualLookupRequestIdRef = useRef(0)
  const manualLookupMutation = useMutation({
    mutationFn: async ({ query }: { query: string; requestId: number }) => {
      // The same words also find who already has a record in the active
      // session, so each result can say "Checked in". A failed lookup (offline,
      // no permission) only leaves the results without that state.
      const sessionId = syncStatus.activeSession?.id
      const [students, attendance] = await Promise.all([
        StudentsService.readStudents({
          query: {
            skip: 0,
            limit: 10,
            search: query,
            academic_year_id: pickedEvent?.academic_year_id,
          },
          throwOnError: false,
        }),
        eventId && sessionId
          ? AttendanceService.readAttendances({
              query: {
                event_id: eventId,
                attendance_session_id: sessionId,
                search: query,
                limit: 50,
              },
              throwOnError: false,
            }).catch(() => null)
          : Promise.resolve(null),
      ])
      return { students, attendance: attendance?.data?.data ?? [] }
    },
    onSuccess: (result, variables) => {
      if (variables.requestId !== manualLookupRequestIdRef.current) return
      if (!eventId) {
        toast.error("Please select an event first")
        return
      }
      setManualResults(result.students.data?.data ?? [])
      setManualAttendance(
        new Map(
          result.attendance
            .filter((record) => record.student_number)
            .map((record) => [record.student_number as string, record]),
        ),
      )
      setShowManualPicker(true)
    },
    onError: (_error, variables) => {
      if (variables.requestId !== manualLookupRequestIdRef.current) return
      // The saved list already shows the results.
      if (!syncStatus.roster) toast.error("Search failed")
    },
  })

  const [manualResults, setManualResults] = useState<StudentPublic[]>([])
  const [manualAttendance, setManualAttendance] = useState<
    Map<string, AttendancePublic>
  >(new Map())
  // What a manual search result already has in the active session: the
  // server's record first, else a scan of it waiting on this device.
  const manualState = (
    student: StudentPublic,
  ): { text: string; tone: string } | null => {
    const record = manualAttendance.get(student.student_number)
    if (record?.status) {
      const time =
        record.status !== "completed" && record.time_in
          ? new Date(record.time_in).toLocaleTimeString([], {
              hour: "numeric",
              minute: "2-digit",
            })
          : ""
      return {
        text: `${attendanceLabel(record.status)}${time ? ` ${time}` : ""}`,
        tone: statusTone(record.status),
      }
    }
    const sessionId = syncStatus.activeSession?.id
    const waiting = syncStatus.eventScans.some(
      (scan) =>
        student.attendee_id &&
        scan.attendee_id === student.attendee_id &&
        scan.attendance_session_id === sessionId &&
        scan.sync_status !== "REJECTED",
    )
    return waiting
      ? { text: "Scanned on this device", tone: statusTone("pending") }
      : null
  }
  const [showManualPicker, setShowManualPicker] = useState(false)

  const closePicker = () => {
    setShowManualPicker(false)
    setManualResults([])
    setManualSearch("")
  }

  // Someone picked from the saved list; works without signal.
  const submitListed = async (entry: RosterEntryRecord) => {
    try {
      if (!eventId || !syncStatus.roster) return
      const activeSession = await getActiveAttendanceSession(eventId)
      if (!activeSession) {
        toast.error("No active attendance session")
        return
      }
      if (!(await announce(activeSession, syncStatus.roster, entry))) return
      await enqueueScan({
        event_id: eventId,
        attendance_session_id: activeSession.id,
        attendee_id: entry.attendee_id,
        credential_value: "",
        scan_method: "manual",
      })
      toast.success(`Attendance queued - ${entry.person_name}`)
    } catch {
      toast.error("Failed to submit manual scan")
    } finally {
      closePicker()
    }
  }

  const submitManualScan = async (student: StudentPublic) => {
    try {
      if (!eventId) {
        toast.error("No event selected")
        return
      }
      const attendeeResp = await AttendeesService.readAttendees({
        query: { person_id: student.person_id ?? "", limit: 1 },
        throwOnError: false,
      })
      const attendeeId = attendeeResp.data?.data?.[0]?.id
      if (!attendeeId) {
        toast.error("No attendee record found for this student")
        return
      }
      const activeSession = await getActiveAttendanceSession(eventId)
      if (!activeSession) {
        toast.error("No active attendance session")
        return
      }
      const accountId = await getOfflineAccountId()
      const queued = await getAllQueuedScans()
      const alreadyQueued = queued.some(
        (record) =>
          record.account_id === accountId &&
          !record.synced &&
          record.event_id === eventId &&
          record.attendance_session_id === activeSession.id &&
          record.attendee_id === attendeeId,
      )
      if (alreadyQueued) {
        showResult(
          activeSession,
          "duplicate",
          "Already queued for this attendee",
          student,
        )
        toast.info("Already queued for this attendee")
        return
      }
      await enqueueScan({
        event_id: eventId,
        attendance_session_id: activeSession.id,
        attendee_id: attendeeId,
        credential_value: "",
        scan_method: "manual",
      })
      showResult(activeSession, "unverified", "Saved, not checked", student)
      toast.success(
        `Attendance queued - ${student.person_name ?? student.student_number}`,
      )
    } catch {
      toast.error("Failed to submit manual scan")
    } finally {
      closePicker()
    }
  }

  useEffect(() => {
    const requestId = ++manualLookupRequestIdRef.current
    const query = manualSearch.trim()
    if (!query) {
      setManualResults([])
      setShowManualPicker(false)
      return
    }
    const timeout = window.setTimeout(() => {
      setShowManualPicker(false)
      manualLookupMutation.mutate({ query, requestId })
    }, 300)
    return () => window.clearTimeout(timeout)
  }, [manualSearch, manualLookupMutation.mutate])

  // With a saved list, search it: instant, offline, and accents do not matter.
  const listMatches = syncStatus.roster
    ? searchRoster(syncStatus.roster, manualSearch)
    : null
  // The server search only adds the section to these rows when online.
  const sectionOf = new Map(
    (manualLookupMutation.data?.students.data?.data ?? []).map((student) => [
      student.student_number,
      student.section_label,
    ]),
  )

  return (
    <div className="mx-auto grid w-full max-w-5xl grid-cols-1 gap-6 lg:grid-cols-2">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 max-lg:order-1 lg:col-span-2">
        <div>
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
            Attendance Scanner
          </h1>
        </div>
        <div className="flex items-center gap-2">
          <Select
            value={eventId || ""}
            onValueChange={(value) =>
              navigate({
                to: "/scanner",
                search: { event_id: value || undefined },
              })
            }
          >
            <SelectTrigger className="w-full sm:w-[260px]">
              <SelectValue placeholder="Select event..." />
            </SelectTrigger>
            <SelectContent>
              {events.length === 0 ? (
                <SelectItem value="none" disabled>
                  No open events
                </SelectItem>
              ) : null}
              {events.map((e) => (
                <SelectItem key={e.id} value={e.id}>
                  {e.event_name}
                  {e.status === "open" ? "" : ` (${e.status})`}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <Card
        className={`max-lg:order-2 ${
          syncStatus.activeSession?.session_type === "TIME_IN"
            ? "border-2 border-green-600 bg-green-500/5"
            : syncStatus.activeSession?.session_type === "TIME_OUT"
              ? "border-2 border-orange-500 bg-orange-500/5"
              : "border border-dashed"
        }`}
        data-testid="active-attendance-mode"
      >
        <CardContent className="flex items-center justify-between gap-4 py-4">
          <div className="space-y-1">
            <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Current attendance mode
            </div>
            <div className="text-xl font-bold">
              {!eventId
                ? "NO EVENT SELECTED"
                : syncStatus.activeSession
                  ? `${getSessionLabel(syncStatus.activeSession.session_type, syncStatus.activeSession.name)} ACTIVE`
                  : "NO ACTIVE SESSION"}
            </div>
            <p className="text-sm text-muted-foreground">
              {!eventId
                ? "Pick an event above to see its attendance mode."
                : syncStatus.activeSession
                  ? [
                      syncStatus.activeSession.name,
                      formatTime(syncStatus.activeSession.late_cutoff) &&
                        `Late after ${formatTime(syncStatus.activeSession.late_cutoff)?.replace(" ", "\u00a0")}`,
                      syncStatus.activeSession.session_type === "TIME_IN" &&
                        pickedEvent?.attendance_mode === "time_in_time_out" &&
                        `Scan again ${TIME_OUT_GAP_MINUTES}+ minutes after Time-In for Time-Out`,
                    ]
                      .filter(Boolean)
                      .join(" · ")
                  : pickedEvent && pickedEvent.status !== "open"
                    ? `This event is ${pickedEvent.status}. Open it before scanning.`
                    : "Scanning is disabled until an officer activates a session."}
            </p>
          </div>
          <Badge
            variant={
              syncStatus.activeSession?.session_type === "TIME_IN"
                ? "default"
                : "outline"
            }
          >
            {syncStatus.activeSession
              ? getSessionLabel(
                  syncStatus.activeSession.session_type,
                  syncStatus.activeSession.name,
                )
              : "INACTIVE"}
          </Badge>
        </CardContent>
      </Card>

      {lastResult ? (
        <Card
          className={`border-2 transition-all max-lg:order-3 ${RESULT_STYLE[lastResult.type].card}`}
          data-testid="scan-result"
        >
          <CardContent className="pt-6 flex items-start justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <Badge
                  className={`border-transparent text-white ${RESULT_STYLE[lastResult.type].badge}`}
                >
                  {RESULT_LABEL[lastResult.type]}
                </Badge>
                <span className="text-xs text-muted-foreground">
                  {lastResult.timestamp}
                </span>
              </div>
              <div className="text-2xl font-bold tracking-tight">
                {lastResult.name ?? lastResult.message}
              </div>
              {lastResult.name && (
                <div className="text-sm text-muted-foreground">
                  {[lastResult.studentNumber, lastResult.message]
                    .filter(Boolean)
                    .join(" · ")}
                </div>
              )}
            </div>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setLastResult(null)}
              className="text-xs"
            >
              Ready for Next
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="flex items-center justify-center gap-2 py-3 px-4 rounded-lg border border-dashed text-sm text-muted-foreground bg-muted/30 max-lg:order-3">
          <CheckCircle className="h-4 w-4 text-green-500" />
          <span>
            {!eventId
              ? "Pick an event to start scanning"
              : pickedEvent && pickedEvent.status !== "open"
                ? "This event is not open for scanning"
                : "Ready for attendee scan or manual lookup"}
          </span>
        </div>
      )}

      <Card className={nfcSupported ? "max-lg:order-5" : "max-lg:order-6"}>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            {permissionGranted ? (
              <Wifi className="h-5 w-5 text-green-500" />
            ) : (
              <Wifi className="h-5 w-5 text-muted-foreground" />
            )}
            NFC Scanner
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {!nfcSupported && (
            <p className="text-sm text-muted-foreground">
              Web NFC is not supported in this browser. Use QR scanning or
              manual search instead.
            </p>
          )}
          <div className="flex items-center gap-2">
            <Input
              placeholder="Card code"
              value={nfcUid}
              onChange={(e) => setNfcUid(e.target.value.toUpperCase())}
              onKeyDown={(e) => {
                if (e.key === "Enter" && nfcUid.trim()) {
                  e.preventDefault()
                  void handleNfcLookup(nfcUid.trim().toUpperCase())
                }
              }}
              disabled={scanning || !eventId}
              className="flex-1 font-mono"
            />
            <LoadingButton
              loading={scanning}
              onClick={scanNfc}
              disabled={scanning || !nfcSupported || !eventId}
              title={eventId ? undefined : "Pick an event first"}
            >
              {permissionDenied ? "Request Permission" : "Scan NFC Tag"}
            </LoadingButton>
            {scanning && (
              <Button variant="outline" onClick={stopNfcScanning}>
                <XCircle className="mr-1 h-4 w-4" />
                Cancel
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      <Card className={nfcSupported ? "max-lg:order-6" : "max-lg:order-5"}>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Camera className="h-5 w-5" />
            QR Scanner
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {!qrSupported ? (
            <div className="flex items-center gap-3 text-muted-foreground">
              <CameraOff className="h-6 w-6" />
              <p className="text-sm">
                QR scanning is not supported in this browser or device.
              </p>
            </div>
          ) : (
            <>
              <div id="qr-reader" className="overflow-hidden rounded-lg" />
              <div className="flex gap-2">
                <LoadingButton
                  loading={qrScanning}
                  onClick={scanQr}
                  disabled={qrScanning || !eventId}
                  title={eventId ? undefined : "Pick an event first"}
                  className="flex-1"
                >
                  Start QR Scanner
                </LoadingButton>
                <Button
                  variant="outline"
                  onClick={stopQrScanning}
                  disabled={!qrScanning}
                >
                  Stop
                </Button>
              </div>
              {!qrPermissionGranted && (
                <p className="text-sm text-muted-foreground">
                  Camera permission is requested when scanning starts.
                </p>
              )}
            </>
          )}
        </CardContent>
      </Card>

      <Card className="max-lg:order-4">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Search className="h-5 w-5" />
            Manual Search
          </CardTitle>
        </CardHeader>
        <CardContent>
          <Input
            placeholder="Search by student number or name..."
            value={manualSearch}
            aria-label="Search students for manual attendance"
            disabled={!eventId}
            title={eventId ? undefined : "Pick an event first"}
            onChange={(e) => {
              setManualSearch(e.target.value)
              setShowManualPicker(false)
            }}
            className="w-full"
          />
          {listMatches && manualSearch.trim() && (
            <div className="mt-3 max-h-60 space-y-2 overflow-y-auto">
              {listMatches.length === 0 && (
                <p className="text-sm text-muted-foreground">
                  No matching students on this event's list.
                </p>
              )}
              {listMatches.slice(0, 10).map((entry) => (
                <button
                  key={entry.attendee_id}
                  type="button"
                  onClick={() => submitListed(entry)}
                  className="w-full text-left px-3 py-2 rounded-md border hover:bg-accent transition-colors"
                >
                  <div className="font-medium">{entry.person_name}</div>
                  <div className="text-sm text-muted-foreground">
                    {[
                      entry.student_number,
                      sectionOf.get(entry.student_number ?? ""),
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </div>
                  {entry.attendance_status &&
                    syncStatus.roster?.attendance_session_id ===
                      syncStatus.activeSession?.id && (
                      <Badge
                        variant="outline"
                        className={`mt-1 ${statusTone(entry.attendance_status)}`}
                      >
                        {attendanceLabel(entry.attendance_status)}
                      </Badge>
                    )}
                </button>
              ))}
            </div>
          )}
          {!listMatches && manualLookupMutation.isPending && (
            <p className="text-sm text-muted-foreground" role="status">
              Searching students…
            </p>
          )}
          {!listMatches && showManualPicker && manualResults.length === 0 && (
            <p className="mt-3 text-sm text-muted-foreground">
              No matching students found.
            </p>
          )}
          {!listMatches && showManualPicker && manualResults.length > 0 && (
            <div className="mt-3 max-h-60 space-y-2 overflow-y-auto">
              {manualResults.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => submitManualScan(s)}
                  className="w-full text-left px-3 py-2 rounded-md border hover:bg-accent transition-colors"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-medium">
                        {s.person_name ?? s.student_number}
                      </div>
                      <div className="text-sm text-muted-foreground">
                        {[s.student_number, s.section_label]
                          .filter(Boolean)
                          .join(" · ")}
                      </div>
                    </div>
                    {(() => {
                      const state = manualState(s)
                      return state ? (
                        <Badge
                          variant="outline"
                          className={`shrink-0 ${state.tone}`}
                        >
                          {state.text}
                        </Badge>
                      ) : null
                    })()}
                  </div>
                </button>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <RecentScans
        className="max-lg:order-7"
        scans={syncStatus.eventScans}
        roster={syncStatus.roster}
      />

      <SyncStatusCard
        className="max-lg:order-8"
        online={syncStatus.online}
        pendingScans={syncStatus.pendingScans}
        unassignedPendingCount={syncStatus.unassignedPendingCount}
        otherAccountPendingCount={syncStatus.otherAccountPendingCount}
        isSyncing={syncStatus.isSyncing}
        onRetry={syncStatus.retrySync}
        roster={syncStatus.roster}
        isDownloadingRoster={syncStatus.isDownloadingRoster}
        onDownloadRoster={syncStatus.downloadRoster}
        eventId={eventId}
        activeSession={syncStatus.activeSession}
      />
    </div>
  )
}

export default Scanner
