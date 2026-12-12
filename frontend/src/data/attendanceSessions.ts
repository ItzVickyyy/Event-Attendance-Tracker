export type AttendanceSessionType = "TIME_IN" | "TIME_OUT" | "CUSTOM"
export type AttendanceSessionStatus =
  | "SCHEDULED"
  | "OPEN"
  | "CLOSED"
  | "CANCELLED"

export interface AttendanceSession {
  id: string
  event_id: string
  session_date: string
  name: string
  session_type: AttendanceSessionType
  start_time?: string | null
  end_time?: string | null
  late_cutoff?: string | null
  status: AttendanceSessionStatus
  display_order: number
  is_active: boolean
  created_at?: string | null
  updated_at?: string | null
}

const apiBase = import.meta.env.VITE_API_URL ?? ""
const cacheKey = (eventId: string) => `attendance-active-session:${eventId}`

const listKey = (eventId: string) => `attendance-sessions:${eventId}`

// When a later session with a start time is due, on this device's clock. The
// server applies the same rule (open_due_session).
function opensAtMillis(session: AttendanceSession): number {
  if (session.display_order <= 0 || !session.start_time) return Number.NaN
  return new Date(
    `${session.session_date}T${session.start_time.slice(0, 5)}`,
  ).getTime()
}

// Offline only: move from the cached active session to one that is now due.
function dueOffline(active: AttendanceSession): AttendanceSession {
  try {
    const saved = JSON.parse(
      localStorage.getItem(listKey(active.event_id)) ?? "[]",
    ) as AttendanceSession[]
    const activeOpens = opensAtMillis(active) || 0
    const due = saved
      .filter(
        (item) =>
          item.status === "SCHEDULED" &&
          opensAtMillis(item) <= Date.now() &&
          opensAtMillis(item) > activeOpens,
      )
      .sort((a, b) => opensAtMillis(b) - opensAtMillis(a))[0]
    return due ? { ...due, status: "OPEN", is_active: true } : active
  } catch {
    return active
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const token = localStorage.getItem("access_token")
  const response = await fetch(`${apiBase}/api/v1${path}`, {
    ...init,
    headers: {
      ...(init?.headers ?? {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      "Content-Type": "application/json",
    },
  })
  if (!response.ok) {
    let detail = "Request failed"
    try {
      const body = await response.json()
      detail = body?.detail ?? detail
    } catch {}
    throw new Error(detail)
  }
  return response.json()
}

export async function getAttendanceSessions(
  eventId: string,
): Promise<AttendanceSession[]> {
  const result = await request<{ data: AttendanceSession[] }>(
    `/attendance-sessions/?event_id=${encodeURIComponent(eventId)}`,
  )
  return result.data
}

export async function getActiveAttendanceSession(
  eventId: string,
): Promise<AttendanceSession | null> {
  try {
    const session = await request<AttendanceSession>(
      `/attendance-sessions/active/${encodeURIComponent(eventId)}`,
    )
    if (
      session.event_id !== eventId ||
      !session.is_active ||
      session.status !== "OPEN"
    ) {
      localStorage.removeItem(cacheKey(eventId))
      return null
    }
    localStorage.setItem(cacheKey(eventId), JSON.stringify(session))
    // Kept for switching while offline. Not awaited, so a scan never waits.
    getAttendanceSessions(eventId)
      .then((all) =>
        localStorage.setItem(listKey(eventId), JSON.stringify(all)),
      )
      .catch(() => {})
    return session
  } catch {
    // When online, the server is authoritative. A cached session must not
    // remain active after the server reports no active session or is reached
    // but rejects the request. Use a previously confirmed open session only
    // for genuine offline operation.
    if (navigator.onLine) {
      localStorage.removeItem(cacheKey(eventId))
      return null
    }
    const cached = localStorage.getItem(cacheKey(eventId))
    if (!cached) return null
    try {
      const session = JSON.parse(cached) as AttendanceSession
      if (
        session.event_id !== eventId ||
        !session.is_active ||
        session.status !== "OPEN"
      ) {
        localStorage.removeItem(cacheKey(eventId))
        return null
      }
      return dueOffline(session)
    } catch {
      localStorage.removeItem(cacheKey(eventId))
      return null
    }
  }
}

export async function createAttendanceSession(
  session: Omit<AttendanceSession, "id" | "created_at" | "updated_at">,
): Promise<AttendanceSession> {
  const created = await request<AttendanceSession>("/attendance-sessions/", {
    method: "POST",
    body: JSON.stringify(session),
  })
  if (created.is_active)
    localStorage.setItem(cacheKey(created.event_id), JSON.stringify(created))
  return created
}

export async function activateAttendanceSession(
  id: string,
): Promise<AttendanceSession> {
  const activated = await request<AttendanceSession>(
    `/attendance-sessions/${id}/activate`,
    { method: "POST" },
  )
  localStorage.setItem(cacheKey(activated.event_id), JSON.stringify(activated))
  return activated
}

export async function closeAttendanceSession(
  id: string,
): Promise<AttendanceSession> {
  const closed = await request<AttendanceSession>(
    `/attendance-sessions/${id}/close`,
    { method: "POST" },
  )
  localStorage.removeItem(cacheKey(closed.event_id))
  return closed
}

export interface SessionRosterEntry {
  event_id: string
  attendee_id: string
  registration_status: string
  person_name: string
  student_number?: string | null
  email?: string | null
  section?: string | null
  attendance_session_id?: string | null
  attendance_status?: string | null
  time_in?: string | null
  time_out?: string | null
  is_late?: boolean
  scan_method?: string | null
  attendance_id?: string | null
  scanned_by_name?: string | null
  recorded_at?: string | null
  credentials: Array<{
    credential_type: string
    credential_value: string
    is_active: boolean
  }>
}

export async function getEventRoster(
  eventId: string,
  attendanceSessionId?: string,
  // Email and section, for administrators (the Live Roster table). The scanner
  // leaves this off so its offline roster carries no personal details.
  includeDetails = false,
): Promise<SessionRosterEntry[]> {
  const params = new URLSearchParams()
  if (attendanceSessionId)
    params.set("attendance_session_id", attendanceSessionId)
  if (includeDetails) params.set("include_details", "true")
  const query = params.size > 0 ? `?${params.toString()}` : ""
  const result = await request<{ data: SessionRosterEntry[] }>(
    `/events/${encodeURIComponent(eventId)}/roster/${query}`,
  )
  return result.data
}
