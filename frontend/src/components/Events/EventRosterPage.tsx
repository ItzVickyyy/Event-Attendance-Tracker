import { useQuery } from "@tanstack/react-query"
import type { ColumnDef } from "@tanstack/react-table"
import {
  IdCard,
  Keyboard,
  type LucideIcon,
  Nfc,
  QrCode,
  RefreshCw,
} from "lucide-react"
import { useState } from "react"
import { DataTable } from "@/components/Common/DataTable"
import { ErrorState, LoadingState } from "@/components/Common/FeedbackState"
import {
  FilterSearch,
  FilterSelect,
  ResetFiltersButton,
} from "@/components/Common/FilterControls"
import { badgeTone, statusTone } from "@/components/Common/statusStyles"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  type AttendanceSession,
  getAttendanceSessions,
  getEventRoster,
  type SessionRosterEntry,
} from "@/data/attendanceSessions"

const lateText = (entry: SessionRosterEntry) =>
  entry.is_late ? "Late" : entry.attendance_status ? "On time" : "—"

const scanText = (entry: SessionRosterEntry) =>
  entry.scan_method ??
  (entry.credentials?.some((credential) => credential.is_active)
    ? "Credential ready"
    : "—")

type RosterFilters = {
  search: string
  attendance: string
  registration: string
  attendee: string
  late: string
}

const noRosterFilters: RosterFilters = {
  search: "",
  attendance: "all",
  registration: "all",
  attendee: "all",
  late: "all",
}

const attendanceText = (entry: SessionRosterEntry) =>
  entry.attendance_status ?? "Absent"

const capitalize = (value: string) =>
  value ? value.charAt(0).toLocaleUpperCase() + value.slice(1) : value

// Options built from the loaded roster, so only values that occur are offered.
const valueOptions = (values: string[], allLabel: string) => [
  { value: "all", label: allLabel },
  ...[...new Set(values.filter(Boolean))]
    .sort((a, b) => a.localeCompare(b))
    .map((value) => ({ value, label: capitalize(value) })),
]

// Every typed word must match the name or the student number.
const rosterMatches = (entry: SessionRosterEntry, filters: RosterFilters) => {
  const words = filters.search.trim().toLocaleLowerCase().split(/\s+/)
  const haystack = [entry.person_name, entry.student_number ?? ""]
    .join(" ")
    .toLocaleLowerCase()
  if (!words.every((word) => haystack.includes(word))) return false
  if (
    filters.attendance !== "all" &&
    attendanceText(entry) !== filters.attendance
  )
    return false
  if (
    filters.registration !== "all" &&
    entry.registration_status !== filters.registration
  )
    return false
  if (filters.attendee === "student" && !entry.student_number) return false
  if (filters.attendee === "walk-in" && entry.student_number) return false
  if (filters.late === "late" && !entry.is_late) return false
  if (filters.late === "on-time" && (entry.is_late || !entry.attendance_status))
    return false
  return true
}

const scanMethods: Record<string, { label: string; icon: LucideIcon }> = {
  nfc: { label: "NFC card", icon: Nfc },
  qr: { label: "QR code", icon: QrCode },
  manual: { label: "Manual search", icon: Keyboard },
}

const timeText = (value: string) => {
  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? ""
    : date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })
}

const Dash = () => <span className="text-muted-foreground">—</span>

function ScanCell({ entry }: { entry: SessionRosterEntry }) {
  if (entry.scan_method) {
    const method = scanMethods[entry.scan_method.toLowerCase()]
    const Icon = method?.icon
    return (
      <Badge variant="outline" className={badgeTone.green}>
        {Icon ? <Icon aria-hidden="true" /> : null}
        {method?.label ?? capitalize(entry.scan_method)}
      </Badge>
    )
  }
  if (scanText(entry) === "Credential ready")
    return (
      <Badge variant="outline" className={badgeTone.teal}>
        <IdCard aria-hidden="true" />
        Credential ready
      </Badge>
    )
  return <Dash />
}

const rosterColumns: ColumnDef<SessionRosterEntry>[] = [
  {
    accessorKey: "person_name",
    header: "Attendee",
    cell: ({ row }) => (
      <div>
        <div className="font-semibold">{row.original.person_name}</div>
        <div className="font-mono text-xs text-muted-foreground">
          {row.original.student_number ?? "Walk-in"}
        </div>
      </div>
    ),
  },
  {
    id: "email",
    header: "Email",
    accessorFn: (entry) => entry.email ?? "",
    cell: ({ row }) =>
      row.original.email ? (
        <span className="break-all text-sm">{row.original.email}</span>
      ) : (
        <Dash />
      ),
  },
  {
    id: "section",
    header: "Section",
    accessorFn: (entry) => entry.section ?? "",
    cell: ({ row }) =>
      row.original.section ? (
        <span className="whitespace-nowrap text-sm">
          {row.original.section}
        </span>
      ) : (
        <Dash />
      ),
  },
  {
    accessorKey: "registration_status",
    header: "Registration Status",
    cell: ({ row }) => {
      const status = row.original.registration_status
      return (
        <Badge
          variant="outline"
          className={
            status.toLowerCase() === "registered"
              ? badgeTone.green
              : statusTone(status)
          }
        >
          {capitalize(status)}
        </Badge>
      )
    },
  },
  {
    id: "attendance",
    header: "Attendance Status",
    accessorFn: attendanceText,
    cell: ({ row }) => {
      const entry = row.original
      const status = attendanceText(entry)
      const since = entry.time_in ? timeText(entry.time_in) : ""
      return (
        <div className="grid gap-1">
          <Badge
            variant="outline"
            className={
              entry.attendance_status ? statusTone(status) : badgeTone.grey
            }
          >
            {capitalize(status)}
          </Badge>
          {since ? (
            <span className="text-xs text-muted-foreground">In {since}</span>
          ) : null}
        </div>
      )
    },
  },
  {
    id: "late",
    header: "Punctuality",
    accessorFn: lateText,
    cell: ({ row }) =>
      row.original.is_late ? (
        <Badge variant="outline" className={badgeTone.amber}>
          Late
        </Badge>
      ) : row.original.attendance_status ? (
        <Badge variant="outline" className={badgeTone.green}>
          On time
        </Badge>
      ) : (
        <Dash />
      ),
  },
  {
    id: "scan",
    header: "Scan Method",
    accessorFn: scanText,
    cell: ({ row }) => <ScanCell entry={row.original} />,
  },
]

// Export and Print of the ticked roster rows. Credential values stay out.
const rosterSelection = {
  getRowId: (row: SessionRosterEntry) => row.attendee_id,
  getRowLabel: (row: SessionRosterEntry) => row.person_name,
  csvName: "event-roster",
  csvRows: (rows: SessionRosterEntry[]) => [
    [
      "Name",
      "Student number",
      "Email",
      "Section",
      "Registration",
      "Attendance",
      "Late",
      "Scan",
    ],
    ...rows.map((row) => [
      row.person_name,
      row.student_number ?? "Walk-in",
      row.email ?? "",
      row.section ?? "",
      row.registration_status,
      row.attendance_status ?? "Absent",
      lateText(row),
      scanText(row),
    ]),
  ],
}

// The roster of an event, shown on the event page (View): one table card with
// its filters in the header band, as the other list pages.
export function EventRosterPanel({ eventId }: { eventId: string }) {
  const [selectedSessionId, setSelectedSessionId] = useState<string>("")
  const [filters, setFilters] = useState<RosterFilters>(noRosterFilters)
  const setFilter = (key: keyof RosterFilters) => (value: string) =>
    setFilters((current) => ({ ...current, [key]: value }))
  const sessionsQuery = useQuery({
    queryKey: ["attendanceSessions", eventId],
    queryFn: () => getAttendanceSessions(eventId),
  })
  const rosterQuery = useQuery({
    // Own key: the Overview shares ["eventRoster", id, ""] and has no details.
    queryKey: ["eventRoster", eventId, selectedSessionId, "details"],
    queryFn: () =>
      getEventRoster(eventId, selectedSessionId || undefined, true),
  })
  const roster: SessionRosterEntry[] = rosterQuery.data ?? []
  const filteredRoster = roster.filter((entry) => rosterMatches(entry, filters))
  const hasFilters =
    JSON.stringify(filters) !== JSON.stringify(noRosterFilters) ||
    selectedSessionId !== ""
  const resetFilters = () => {
    setFilters(noRosterFilters)
    setSelectedSessionId("")
  }
  const sessions: AttendanceSession[] = sessionsQuery.data ?? []
  const sessionOptions = [
    { value: "all", label: "All sessions" },
    ...sessions.map((session) => ({
      value: session.id,
      label: `${session.name} · ${session.session_date}`,
    })),
  ]
  return (
    <DataTable
      title="Live Roster"
      description={
        selectedSessionId
          ? "Registered attendees and their attendance in the chosen session."
          : "Registered attendees. Pick a session to see who attended."
      }
      filters={
        <div className="flex flex-col gap-3">
          <div className="grid min-w-0 gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-[2fr_repeat(5,minmax(0,1fr))]">
            <FilterSearch
              className="sm:col-span-2 lg:col-span-3 2xl:col-span-1"
              ariaLabel="Search event roster"
              value={filters.search}
              onChange={setFilter("search")}
              placeholder="Search by attendee name or student number"
            />
            <FilterSelect
              id="event-roster-session-filter"
              label="Session"
              value={selectedSessionId || "all"}
              onChange={(value) =>
                setSelectedSessionId(value === "all" ? "" : value)
              }
              options={sessionOptions}
            />
            <FilterSelect
              id="event-roster-attendance-filter"
              label="Attendance"
              value={filters.attendance}
              onChange={setFilter("attendance")}
              options={valueOptions(
                ["Absent", ...roster.map(attendanceText)],
                "All attendance",
              )}
            />
            <FilterSelect
              id="event-roster-registration-filter"
              label="Registration"
              value={filters.registration}
              onChange={setFilter("registration")}
              options={valueOptions(
                roster.map((entry) => entry.registration_status),
                "All registrations",
              )}
            />
            <FilterSelect
              id="event-roster-attendee-filter"
              label="Attendee"
              value={filters.attendee}
              onChange={setFilter("attendee")}
              options={[
                { value: "all", label: "All attendees" },
                { value: "student", label: "Students" },
                { value: "walk-in", label: "Walk-ins" },
              ]}
            />
            <FilterSelect
              id="event-roster-late-filter"
              label="Late"
              value={filters.late}
              onChange={setFilter("late")}
              options={[
                { value: "all", label: "Late and on time" },
                { value: "late", label: "Late" },
                { value: "on-time", label: "On time" },
              ]}
            />
          </div>
          {selectedSessionId ? (
            <div className="flex justify-end">
              <Button
                variant="outline"
                className="min-h-11"
                onClick={() => rosterQuery.refetch()}
              >
                <RefreshCw aria-hidden="true" />
                Refresh
              </Button>
            </div>
          ) : null}
        </div>
      }
      state={
        rosterQuery.isLoading ? (
          <LoadingState title="Loading roster…" />
        ) : rosterQuery.isError ? (
          <ErrorState
            title="Unable to load roster."
            description="Check your connection and try again."
            onRetry={() => rosterQuery.refetch()}
          />
        ) : undefined
      }
      columns={rosterColumns}
      data={rosterQuery.isLoading || rosterQuery.isError ? [] : filteredRoster}
      selection={rosterSelection}
      emptyTitle={
        roster.length === 0
          ? "No attendees yet"
          : "No attendees match your filters"
      }
      emptyDescription={
        roster.length === 0
          ? "No attendees have been registered for this event."
          : "Try a different search or filter."
      }
      emptyAction={
        roster.length > 0 && hasFilters ? (
          <ResetFiltersButton onClick={resetFilters} />
        ) : undefined
      }
    />
  )
}
