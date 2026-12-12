import { useQuery } from "@tanstack/react-query"
import { CalendarClock } from "lucide-react"
import type { EventPublic } from "@/client"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  type AttendanceSession,
  getAttendanceSessions,
} from "@/data/attendanceSessions"
import { AddSession } from "./AddSession"
import { formatDate, formatTime } from "./eventFormat"
import { opensAt, SESSION_TYPES, sessionState } from "./sessionColumns"
import { useSessionChange } from "./useSessionChange"

const typeLabel = (session: AttendanceSession) =>
  SESSION_TYPES.find((item) => item.value === session.session_type)?.label ??
  session.session_type

// The colour bar on the card's left edge follows the session's state.
const barTone = (label: string) =>
  label === "Active"
    ? "border-l-[var(--stat-green)]"
    : label === "Scheduled"
      ? "border-l-[var(--stat-blue)]"
      : "border-l-border"

// The event's attendance sessions with Activate and Close, on the event page.
export function EventSessionsCard({
  event,
  bare = false,
}: {
  event: EventPublic
  /** Inside a pop-up: no card frame and no title. */
  bare?: boolean
}) {
  const eventId = event.id
  const sessionsQuery = useQuery({
    queryKey: ["attendanceSessions", eventId],
    queryFn: () => getAttendanceSessions(eventId),
  })
  const change = useSessionChange(eventId)
  const sessions = sessionsQuery.data ?? []

  return (
    <section
      aria-label="Attendance Sessions"
      className={
        bare
          ? "flex min-w-0 flex-col gap-4"
          : "flex min-w-0 flex-col gap-4 rounded-xl border bg-card p-4 shadow-sm sm:p-5"
      }
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        {bare ? null : (
          <h2 className="flex items-center gap-2.5 text-lg font-semibold tracking-tight">
            <CalendarClock className="size-6 text-brand" aria-hidden="true" />
            Attendance Sessions
          </h2>
        )}
        <AddSession
          eventId={eventId}
          eventDate={event.event_date}
          nextOrder={sessions.length}
          compact
        />
      </div>

      {sessionsQuery.isLoading ? (
        <p className="text-sm text-muted-foreground">Loading sessions…</p>
      ) : sessionsQuery.isError ? (
        <div className="space-y-2" role="alert">
          <p className="text-sm text-destructive">Unable to load sessions.</p>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => sessionsQuery.refetch()}
          >
            Retry loading sessions
          </Button>
        </div>
      ) : sessions.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          No attendance sessions yet. Add a session, then activate it so
          scanners can record attendance.
        </p>
      ) : (
        <ul className="flex max-h-[24rem] flex-col gap-3 overflow-y-auto">
          {sessions.map((session) => {
            const state = sessionState(session)
            const open =
              session.status !== "CLOSED" && session.status !== "CANCELLED"
            const canActivate = open && !session.is_active
            const canClose = session.status === "OPEN"
            const late = formatTime(session.late_cutoff)
            const opens =
              session.status === "SCHEDULED" ? opensAt(session) : null
            return (
              <li
                key={session.id}
                className={`flex flex-wrap items-center justify-between gap-3 rounded-lg border border-l-4 bg-background p-3 ${barTone(state.label)}`}
              >
                <div className="min-w-0 space-y-1">
                  <Badge variant="outline" className={state.tone}>
                    {state.label}
                  </Badge>
                  <p className="break-words font-semibold">{session.name}</p>
                  <p className="text-sm text-muted-foreground">
                    {typeLabel(session)} • {formatDate(session.session_date)}
                    {opens ? ` • Opens at ${opens}` : ""}
                    {late ? ` • Late after ${late}` : ""}
                  </p>
                </div>
                {open ? (
                  <div className="flex shrink-0 gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      className="border-brand text-brand hover:bg-brand/10 hover:text-brand"
                      title="Close session"
                      disabled={!canClose || change.isPending}
                      onClick={() =>
                        change.mutate({ session, action: "close" })
                      }
                    >
                      Close
                    </Button>
                    <Button
                      type="button"
                      title="Activate session"
                      disabled={!canActivate || change.isPending}
                      onClick={() =>
                        change.mutate({ session, action: "activate" })
                      }
                    >
                      Activate
                    </Button>
                  </div>
                ) : null}
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
