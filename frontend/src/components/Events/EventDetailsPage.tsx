import { useQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import {
  AlertCircle,
  ArrowLeft,
  CalendarClock,
  ChevronRight,
  ClipboardList,
  GraduationCap,
  ScanLine,
  UserCheck,
  UserPlus,
  UsersRound,
} from "lucide-react"
import type { ReactNode } from "react"
import { AcademicRegistryService, type EventPublic } from "@/client"
import { SummaryCard } from "@/components/Common/SummaryCard"
import { badgeTone, statusTone } from "@/components/Common/statusStyles"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import {
  getAttendanceSessions,
  getEventRoster,
} from "@/data/attendanceSessions"
import { AddWalkIn } from "./AddWalkIn"
import { scanBlockedReason } from "./EventActions"
import { EventRosterPanel } from "./EventRosterPage"

const capitalize = (value: string) =>
  value ? value.charAt(0).toUpperCase() + value.slice(1) : value

// "2026-10-22" -> "Oct 22, 2026", as BMIRMS shows dates.
const formatDate = (value: string) => {
  const [year, month, day] = value.split("-").map(Number)
  if (!year || !month || !day) return value
  return new Date(year, month - 1, day).toLocaleDateString("en-US", {
    month: "short",
    day: "2-digit",
    year: "numeric",
  })
}

// "13:05" or "13:05:00" -> "1:05 PM".
const formatTime = (value: string | null | undefined) => {
  if (!value) return null
  const [hours, minutes] = value.split(":").map(Number)
  if (Number.isNaN(hours) || Number.isNaN(minutes)) return value
  const suffix = hours >= 12 ? "PM" : "AM"
  return `${hours % 12 || 12}:${String(minutes).padStart(2, "0")} ${suffix}`
}

const timeText = (event: EventPublic) => {
  const start = formatTime(event.start_time)
  const end = formatTime(event.end_time)
  if (start && end) return `${start} – ${end}`
  if (start) return `From ${start}`
  if (end) return `Until ${end}`
  return "—"
}

// A card with the header band of the table cards (`DataTable`): title and
// one muted line above a divider.
function PanelCard({
  title,
  description,
  children,
}: {
  title: string
  description: string
  children: ReactNode
}) {
  return (
    <section className="flex min-w-0 flex-col overflow-hidden rounded-xl border bg-card shadow-sm">
      <div className="border-b p-4 sm:p-5">
        <h2 className="font-semibold tracking-tight">{title}</h2>
        <p className="mt-1 text-sm text-muted-foreground">{description}</p>
      </div>
      {children}
    </section>
  )
}

// Label and value rows, as the BMIRMS resident profile details.
function DetailRow({
  label,
  children,
}: {
  label: string
  children: ReactNode
}) {
  return (
    <div className="grid gap-0.5 px-4 py-3 text-sm sm:grid-cols-[11rem_1fr] sm:gap-4 sm:px-5">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="min-w-0 break-words font-medium">{children}</dd>
    </div>
  )
}

function SetupLink({
  to,
  eventId,
  icon: Icon,
  title,
  description,
}: {
  to: "/events/$eventId/registration" | "/events/$eventId/sessions"
  eventId: string
  icon: typeof ClipboardList
  title: string
  description: string
}) {
  return (
    <Link
      to={to}
      params={{ eventId }}
      className="group flex min-h-11 items-center gap-3 px-4 py-4 transition-colors hover:bg-muted/50 focus-visible:bg-muted/50 focus-visible:outline-none sm:px-5"
    >
      <span className="shrink-0 rounded-lg bg-brand/10 p-2.5 text-brand">
        <Icon className="size-5" aria-hidden="true" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-medium">{title}</span>
        <span className="mt-0.5 block text-sm text-muted-foreground">
          {description}
        </span>
      </span>
      <ChevronRight
        className="size-5 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5"
        aria-hidden="true"
      />
    </Link>
  )
}

function BackToEvents() {
  return (
    <div>
      <Button variant="ghost" size="sm" className="-ml-2" asChild>
        <Link to="/events">
          <ArrowLeft />
          Events
        </Link>
      </Button>
    </div>
  )
}

// The figures above the event's cards, in the Events page Overview layout.
// Present counts people with any attendance record in any session. Same query
// keys as the roster table (all sessions), so no extra requests; both refresh
// every few seconds while the tab is visible.
function EventOverview({ eventId }: { eventId: string }) {
  const rosterQuery = useQuery({
    queryKey: ["eventRoster", eventId, "", "details"],
    queryFn: () => getEventRoster(eventId, undefined, true),
    refetchInterval: 15_000,
  })
  const sessionsQuery = useQuery({
    queryKey: ["attendanceSessions", eventId],
    queryFn: () => getAttendanceSessions(eventId),
  })
  const roster = rosterQuery.data
  const students = roster?.filter((entry) => entry.student_number).length
  const present = roster?.filter((entry) => entry.attendance_status).length
  const rate =
    roster && present !== undefined && roster.length > 0
      ? Math.round((present / roster.length) * 100)
      : undefined
  return (
    <section
      aria-label="Overview"
      className="grid grid-cols-2 gap-3 sm:gap-4 2xl:grid-cols-5"
    >
      <SummaryCard
        title="Registered"
        value={roster?.length}
        loading={rosterQuery.isLoading}
        description="Attendees registered for this event"
        icon={UsersRound}
      />
      <SummaryCard
        title="Present"
        value={present}
        loading={rosterQuery.isLoading}
        description={
          rate === undefined
            ? "Registered attendees with a record"
            : `${rate}% of registered attendees`
        }
        icon={UserCheck}
      />
      <SummaryCard
        title="Students"
        value={students}
        loading={rosterQuery.isLoading}
        description="Registered attendees with a student number"
        icon={GraduationCap}
      />
      <SummaryCard
        title="Walk-ins"
        value={
          roster && students !== undefined
            ? roster.length - students
            : undefined
        }
        loading={rosterQuery.isLoading}
        description="Registered guests without a student number"
        icon={UserPlus}
      />
      <SummaryCard
        title="Sessions"
        value={sessionsQuery.data?.length}
        loading={sessionsQuery.isLoading}
        description="Attendance sessions scanners can use"
        icon={CalendarClock}
      />
    </section>
  )
}

export function EventDetailsPage({ eventId }: { eventId: string }) {
  const query = useQuery({
    queryKey: ["event", eventId],
    queryFn: async (): Promise<EventPublic> => {
      const token = localStorage.getItem("access_token")
      const response = await fetch(
        `${import.meta.env.VITE_API_URL ?? ""}/api/v1/events/${encodeURIComponent(eventId)}`,
        {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        },
      )
      if (!response.ok) {
        if (response.status === 404) throw new Error("Event not found")
        throw new Error("Unable to load event details")
      }
      return response.json()
    },
  })
  const sectionsQuery = useQuery({
    queryKey: ["academicRegistrySections"],
    queryFn: () => AcademicRegistryService.registryReadSections(),
  })
  const event = query.data
  const registrySections = sectionsQuery.data?.data.data ?? []
  const sectionNameById = new Map(
    registrySections.map((section) => {
      const programCode = section.program_code?.trim() ?? ""
      const majorCode = section.major_code?.trim() ?? ""
      const sectionCode =
        section.section_code?.trim() || section.section_name.trim()
      const prefix = [programCode, majorCode].filter(Boolean).join(" ")
      const alreadyFormatted =
        prefix.length > 0 &&
        (sectionCode.toLocaleUpperCase() === prefix.toLocaleUpperCase() ||
          sectionCode
            .toLocaleUpperCase()
            .startsWith(`${prefix.toLocaleUpperCase()} `))
      return [
        section.id,
        alreadyFormatted || !prefix ? sectionCode : `${prefix} ${sectionCode}`,
      ]
    }),
  )

  if (query.isLoading)
    return (
      <div className="flex flex-col gap-6">
        <BackToEvents />
        <div className="rounded-xl border bg-card p-6 shadow-sm">
          <Skeleton className="h-8 w-64 max-w-full" aria-hidden="true" />
          <p className="mt-4 text-sm text-muted-foreground">Loading event…</p>
        </div>
      </div>
    )

  if (query.isError || !event) {
    const eventNotFound =
      query.error instanceof Error && query.error.message === "Event not found"
    return (
      <div className="flex flex-col gap-6">
        <BackToEvents />
        <div className="flex flex-col items-center gap-2 rounded-xl border bg-card p-8 text-center shadow-sm">
          <div className="rounded-full bg-destructive/10 p-3">
            <AlertCircle
              className="size-6 text-destructive"
              aria-hidden="true"
            />
          </div>
          <p className="mt-1 text-base font-medium">
            {eventNotFound
              ? "Event not found."
              : "Unable to load event details."}
          </p>
          <p className="text-sm text-muted-foreground">
            {eventNotFound
              ? "The requested event could not be found."
              : "Check your connection and try again."}
          </p>
          <div className="mt-3 flex flex-wrap justify-center gap-2">
            {!eventNotFound && (
              <Button className="min-h-11" onClick={() => query.refetch()}>
                Retry loading event
              </Button>
            )}
            <Button variant="outline" className="min-h-11" asChild>
              <Link to="/events">
                <ArrowLeft />
                Back to events
              </Link>
            </Button>
          </div>
        </div>
      </div>
    )
  }

  const mode =
    event.attendance_mode === "time_in_time_out"
      ? "Time-In & Time-Out"
      : "Time-In Only"
  const status = event.status || "draft"
  const eligible = event.eligible_section_ids ?? []
  const scanBlocked = scanBlockedReason(status)

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <BackToEvents />
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 flex-wrap items-center gap-3">
            <h1 className="break-words text-2xl font-bold tracking-tight sm:text-3xl">
              {event.event_name}
            </h1>
            <Badge variant="outline" className={statusTone(status)}>
              {capitalize(status)}
            </Badge>
          </div>
          <div className="flex flex-wrap gap-2 sm:shrink-0">
            <AddWalkIn eventId={eventId} />
            {scanBlocked ? (
              <span title={scanBlocked}>
                <Button variant="cta" size="cta" disabled>
                  <ScanLine />
                  Open Scanner
                </Button>
              </span>
            ) : (
              <Button variant="cta" size="cta" asChild>
                <Link to="/scanner" search={{ event_id: event.id }}>
                  <ScanLine />
                  Open Scanner
                </Link>
              </Button>
            )}
          </div>
        </div>
      </div>

      <EventOverview eventId={eventId} />

      <div className="grid gap-6 xl:grid-cols-[1.5fr_1fr]">
        <PanelCard
          title="Event information"
          description="When and how attendance is taken."
        >
          <dl className="divide-y divide-border/60">
            <DetailRow label="Date">{formatDate(event.event_date)}</DetailRow>
            <DetailRow label="Time">{timeText(event)}</DetailRow>
            <DetailRow label="Attendance mode">
              <Badge variant="outline" className={badgeTone.blue}>
                {mode}
              </Badge>
            </DetailRow>
            <DetailRow label="Status">
              <Badge variant="outline" className={statusTone(status)}>
                {capitalize(status)}
              </Badge>
            </DetailRow>
            {event.description?.trim() ? (
              <DetailRow label="Description">
                <span className="whitespace-pre-line font-normal">
                  {event.description}
                </span>
              </DetailRow>
            ) : null}
            <DetailRow label="Eligible sections">
              {sectionsQuery.isLoading ? (
                <span className="font-normal text-muted-foreground">
                  Loading sections…
                </span>
              ) : eligible.length === 0 ? (
                <span className="font-normal text-muted-foreground">
                  No eligible sections configured.
                </span>
              ) : (
                <span className="flex flex-wrap gap-1.5">
                  {eligible.map((sectionId: string) => (
                    <Badge key={sectionId} variant="outline">
                      {sectionNameById.get(sectionId) ?? "Section unavailable"}
                    </Badge>
                  ))}
                </span>
              )}
            </DetailRow>
          </dl>
        </PanelCard>

        <PanelCard
          title="Event setup"
          description="Who may attend and which sessions scanners use."
        >
          <div className="divide-y divide-border/60">
            <SetupLink
              to="/events/$eventId/registration"
              eventId={eventId}
              icon={ClipboardList}
              title="Registration"
              description="Configure event eligibility and registration."
            />
            <SetupLink
              to="/events/$eventId/sessions"
              eventId={eventId}
              icon={CalendarClock}
              title="Attendance Sessions"
              description="Create sessions and choose which session scanners should use."
            />
          </div>
        </PanelCard>
      </div>

      <EventRosterPanel eventId={eventId} />
    </div>
  )
}
