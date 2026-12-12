import { useQuery } from "@tanstack/react-query"
import {
  CalendarClock,
  CalendarDays,
  ClipboardList,
  Clock,
  FileText,
  GraduationCap,
  Pencil,
  UserCheck,
  UserPlus,
  UsersRound,
} from "lucide-react"
import { type ComponentType, type ReactNode, useState } from "react"
import { AcademicRegistryService, type EventPublic } from "@/client"
import { statusTone } from "@/components/Common/statusStyles"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import {
  getAttendanceSessions,
  getEventRoster,
} from "@/data/attendanceSessions"
import { EditEvent } from "./EditEvent"
import { formatDate, formatTime } from "./eventFormat"
import { registrySectionNameMap } from "./sectionNames"

const WEEKDAYS = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
]

const capitalize = (value: string) =>
  value ? value.charAt(0).toUpperCase() + value.slice(1) : value

// "Tuesday, Dec 15, 2026" from the stored "2026-12-15".
function dateText(value: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value)
  if (!match) return formatDate(value) || "—"
  const day = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
  return `${WEEKDAYS[day.getDay()]}, ${formatDate(value)}`
}

const timeText = (event: EventPublic) => {
  const start = formatTime(event.start_time)
  const end = formatTime(event.end_time)
  if (start && end) return `${start} – ${end}`
  if (start) return `From ${start}`
  if (end) return `Until ${end}`
  return "—"
}

function InfoLine({
  icon: Icon,
  children,
}: {
  icon: ComponentType<{ className?: string }>
  children: ReactNode
}) {
  return (
    <li className="flex items-start gap-2.5 text-sm sm:text-base">
      <Icon
        className="mt-0.5 size-4 shrink-0 text-muted-foreground sm:size-5"
        aria-hidden="true"
      />
      <span className="min-w-0 break-words">{children}</span>
    </li>
  )
}

function Stat({
  icon: Icon,
  label,
  value,
  loading,
  note,
}: {
  icon: ComponentType<{ className?: string }>
  label: string
  value: number | undefined
  loading: boolean
  note?: string
}) {
  return (
    <div className="flex min-w-0 flex-col items-center justify-start gap-1 px-2 py-3 text-center">
      <Icon className="size-7 text-brand" aria-hidden="true" />
      {loading ? (
        <Skeleton className="my-1 h-8 w-10" aria-hidden="true" />
      ) : (
        <p className="text-3xl font-bold leading-none tabular-nums">
          {value ?? "—"}
        </p>
      )}
      <p className="text-sm text-muted-foreground">{label}</p>
      {note ? (
        <span className="mt-0.5 rounded-full bg-[color-mix(in_oklab,var(--stat-green)_18%,transparent)] px-2.5 py-0.5 text-xs font-semibold text-[color-mix(in_oklab,var(--stat-green)_62%,var(--foreground))]">
          {note}
        </span>
      ) : null}
    </div>
  )
}

// One card: the event's banner, its details and the five figures. Present
// counts people with any attendance record in any session. Same query keys as
// the roster table (all sessions), so no extra requests; both refresh every
// few seconds while the tab is visible.
export function EventHeroCard({
  event,
  eventId,
}: {
  event: EventPublic
  eventId: string
}) {
  const rosterQuery = useQuery({
    queryKey: ["eventRoster", eventId, "", "details"],
    queryFn: () => getEventRoster(eventId, undefined, true),
    refetchInterval: 15_000,
  })
  const sessionsQuery = useQuery({
    queryKey: ["attendanceSessions", eventId],
    queryFn: () => getAttendanceSessions(eventId),
  })
  const [editing, setEditing] = useState(false)
  const [showAllSections, setShowAllSections] = useState(false)
  const sectionsQuery = useQuery({
    queryKey: ["academicRegistrySections"],
    queryFn: () => AcademicRegistryService.registryReadSections(),
  })
  const sectionNames = registrySectionNameMap(
    sectionsQuery.data?.data.data ?? [],
  )
  const eligible = event.eligible_section_ids ?? []
  const sessions = sessionsQuery.data ?? []
  const activeSession = sessions.find((session) => session.is_active)
  const roster = rosterQuery.data
  const students = roster?.filter((entry) => entry.student_number).length
  const present = roster?.filter((entry) => entry.attendance_status).length
  const rate =
    roster && present !== undefined && roster.length > 0
      ? Math.round((present / roster.length) * 100)
      : undefined
  const status = event.status || "draft"
  const mode =
    event.attendance_mode === "time_in_time_out"
      ? "Time-In & Time-Out"
      : "Time-In Only"
  const loading = rosterQuery.isLoading

  return (
    <section
      aria-label="Event information"
      className="grid overflow-hidden rounded-xl border bg-card shadow-sm xl:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)]"
    >
      <div className="flex min-w-0 flex-col gap-3 p-4 sm:p-5 xl:py-5">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="break-words text-2xl font-bold tracking-tight sm:text-3xl">
            {event.event_name}
          </h2>
          <Badge variant="outline" className={statusTone(status)}>
            {capitalize(status)}
          </Badge>
        </div>
        <ul className="space-y-2">
          <InfoLine icon={CalendarDays}>{dateText(event.event_date)}</InfoLine>
          <InfoLine icon={Clock}>{timeText(event)}</InfoLine>
          <InfoLine icon={UsersRound}>{mode}</InfoLine>
          <InfoLine icon={CalendarClock}>
            {sessionsQuery.isLoading
              ? "Loading sessions…"
              : `${sessions.length} ${sessions.length === 1 ? "session" : "sessions"}`}
            {activeSession ? (
              <span className="text-muted-foreground">
                {" "}
                • Active: {activeSession.name}
              </span>
            ) : null}
          </InfoLine>
          <InfoLine icon={ClipboardList}>
            <span className="flex flex-col gap-1.5">
              <span className="text-muted-foreground">Eligible sections</span>
              <span className="flex flex-wrap items-center gap-1.5">
                {sectionsQuery.isLoading ? (
                  <span className="text-muted-foreground">
                    Loading sections…
                  </span>
                ) : eligible.length === 0 ? (
                  <span className="text-muted-foreground">None selected</span>
                ) : (
                  (showAllSections ? eligible : eligible.slice(0, 8)).map(
                    (sectionId) => (
                      <Badge key={sectionId} variant="outline">
                        {sectionNames.get(sectionId) ?? "Section unavailable"}
                      </Badge>
                    ),
                  )
                )}
                {eligible.length > 8 ? (
                  <Button
                    type="button"
                    variant="link"
                    size="sm"
                    className="h-auto px-1 py-0"
                    onClick={() => setShowAllSections((value) => !value)}
                  >
                    {showAllSections
                      ? "Show less"
                      : `+${eligible.length - 8} more`}
                  </Button>
                ) : null}
              </span>
            </span>
          </InfoLine>
          {event.description?.trim() ? (
            <InfoLine icon={FileText}>
              <span className="line-clamp-3 whitespace-pre-line text-muted-foreground">
                {event.description}
              </span>
            </InfoLine>
          ) : null}
        </ul>
        <div className="mt-auto flex justify-end pt-2">
          <Button
            variant="outline"
            className="border-brand text-brand hover:bg-brand/10 hover:text-brand"
            onClick={() => setEditing(true)}
          >
            <Pencil />
            Edit Event
          </Button>
          <EditEvent event={event} open={editing} onOpenChange={setEditing} />
        </div>
      </div>

      <section
        aria-label="Overview"
        className="grid grid-cols-3 items-center gap-y-2 border-t py-2 sm:grid-cols-5 xl:border-l xl:border-t-0 xl:py-5 [&>*+*]:sm:border-l"
      >
        <Stat
          icon={UsersRound}
          label="Registered"
          value={roster?.length}
          loading={loading}
        />
        <Stat
          icon={UserCheck}
          label="Present"
          value={present}
          loading={loading}
          note={rate === undefined ? undefined : `${rate}%`}
        />
        <Stat
          icon={GraduationCap}
          label="Students"
          value={students}
          loading={loading}
        />
        <Stat
          icon={UserPlus}
          label="Walk-ins"
          value={
            roster && students !== undefined
              ? roster.length - students
              : undefined
          }
          loading={loading}
        />
        <Stat
          icon={CalendarClock}
          label="Sessions"
          value={sessionsQuery.data?.length}
          loading={sessionsQuery.isLoading}
        />
      </section>
    </section>
  )
}
