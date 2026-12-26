import type { AttendanceSession } from "./attendanceSessions"
import type { QueuedScanRecord, RosterEntryRecord, RosterRecord } from "./index"

// What the scanner tells the officer, decided on the device from the saved
// list. Mirrors record_registered_attendance in the backend; keep them alike.
export type ScanOutcome =
  | { kind: "in" | "late" | "out" }
  | { kind: "already"; time?: string; timedOut: boolean; waiting: boolean }

// Same as MIN_TIME_OUT_GAP in backend services/attendance_processing.py.
export const TIME_OUT_GAP_MINUTES = 5

// The API may send a time without a zone; it is UTC.
function millis(value: string): number {
  return Date.parse(/(Z|[+-]\d\d:?\d\d)$/.test(value) ? value : `${value}Z`)
}

export function findByCredential(
  roster: RosterRecord | null,
  value: string,
  type: "nfc" | "qr",
): RosterEntryRecord | undefined {
  const wanted = value.toUpperCase()
  return roster?.entries.find((entry) =>
    entry.credentials.some(
      (credential) =>
        credential.is_active &&
        credential.credential_type === type &&
        credential.credential_value.toUpperCase() === wanted,
    ),
  )
}

export function isScanOf(
  scan: QueuedScanRecord,
  entry: RosterEntryRecord,
): boolean {
  if (scan.attendee_id) return scan.attendee_id === entry.attendee_id
  const value = scan.credential_value.toUpperCase()
  return entry.credentials.some(
    (credential) => credential.credential_value.toUpperCase() === value,
  )
}

export function scanOutcome({
  entry,
  roster,
  scans,
  session,
  timeOutEvent,
  now = new Date(),
}: {
  entry: RosterEntryRecord
  roster: RosterRecord
  /** This device and account's queued scans. */
  scans: QueuedScanRecord[]
  session: AttendanceSession
  timeOutEvent: boolean
  now?: Date
}): ScanOutcome {
  const listIsForSession = roster.attendance_session_id === session.id
  const own = scans
    .filter(
      (scan) =>
        scan.event_id === roster.event_id &&
        scan.attendance_session_id === session.id &&
        scan.sync_status !== "REJECTED" &&
        isScanOf(scan, entry) &&
        // A list downloaded after the upload is newer than this scan.
        !(
          listIsForSession &&
          scan.synced &&
          (scan.synced_at ?? "") < roster.downloaded_at
        ),
    )
    .sort((a, b) => a.client_timestamp.localeCompare(b.client_timestamp))

  const listed = listIsForSession && Boolean(entry.attendance_status)
  const timeIn = listed
    ? (entry.time_in ?? undefined)
    : own[0]?.client_timestamp

  if (listed || own.length > 0) {
    const timedOut =
      Boolean(listed && entry.time_out) ||
      Boolean(
        timeIn &&
          own.some(
            (scan) =>
              millis(scan.client_timestamp) - millis(timeIn) >=
              TIME_OUT_GAP_MINUTES * 60_000,
          ),
      )
    const isTimeOut =
      session.session_type === "TIME_IN" &&
      timeOutEvent &&
      !timedOut &&
      Boolean(timeIn) &&
      now.getTime() - millis(timeIn as string) >= TIME_OUT_GAP_MINUTES * 60_000
    if (isTimeOut) return { kind: "out" }
    return {
      kind: "already",
      time: timeIn,
      timedOut,
      waiting: own.some((scan) => !scan.synced),
    }
  }

  if (session.session_type === "TIME_OUT") return { kind: "out" }
  const [hour, minute] = (session.late_cutoff ?? "").split(":").map(Number)
  const late =
    Number.isFinite(hour) &&
    Number.isFinite(minute) &&
    now.getHours() * 60 + now.getMinutes() > hour * 60 + minute
  return { kind: late ? "late" : "in" }
}

// Lowercase without accents, so "pena" finds "Peña".
function fold(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
}

/** Every typed word must be in the name or student number, in any order. */
export function searchRoster(
  roster: RosterRecord,
  query: string,
): RosterEntryRecord[] {
  const words = fold(query).split(/\s+/).filter(Boolean)
  if (words.length === 0) return []
  return roster.entries
    .filter((entry) => {
      const text = fold(`${entry.person_name} ${entry.student_number ?? ""}`)
      return words.every((word) => text.includes(word))
    })
    .sort((a, b) => a.person_name.localeCompare(b.person_name))
}
