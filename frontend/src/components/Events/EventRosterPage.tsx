import { useQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { RefreshCw } from "lucide-react"
import { useState } from "react"
import { attendanceLabel } from "@/components/Attendance/attendanceLabel"
import {
  attendeeColumns,
  attendeeSelection,
  rowFromRoster,
} from "@/components/Attendance/attendeeTable"
import { DataTable } from "@/components/Common/DataTable"
import { ErrorState, LoadingState } from "@/components/Common/FeedbackState"
import {
  FilterSearch,
  FilterSelect,
  ResetFiltersButton,
} from "@/components/Common/FilterControls"
import { Button } from "@/components/ui/button"
import {
  type AttendanceSession,
  getAttendanceSessions,
  getEventRoster,
  type SessionRosterEntry,
} from "@/data/attendanceSessions"

type RosterFilters = {
  search: string
  attendance: string
  attendee: string
  late: string
}

const noRosterFilters: RosterFilters = {
  search: "",
  attendance: "all",
  attendee: "all",
  late: "all",
}

const attendanceText = (entry: SessionRosterEntry) =>
  entry.attendance_status ?? "Absent"

// Options built from the loaded roster, so only values that occur are offered.
const valueOptions = (values: string[], allLabel: string) => [
  { value: "all", label: allLabel },
  ...[...new Set(values.filter(Boolean))]
    .map((value) => ({ value, label: attendanceLabel(value) }))
    .sort((a, b) => a.label.localeCompare(b.label)),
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
  if (filters.attendee === "student" && !entry.student_number) return false
  if (filters.attendee === "walk-in" && entry.student_number) return false
  if (filters.late === "late" && !entry.is_late) return false
  if (filters.late === "on-time" && (entry.is_late || !entry.attendance_status))
    return false
  return true
}

const rosterColumns = attendeeColumns({ showEvent: false })
const rosterSelection = attendeeSelection({
  showEvent: false,
  csvName: "event-roster",
})

// The roster of an event, shown on the event page (View): one table card with
// its filters in the header band, as the other list pages.
//
// People who have not been scanned are NOT listed while the event is going on:
// they are shown as Absent only once the event is closed (display only, nothing
// is written to the database; the server roster still carries everyone).
export function EventRosterPanel({
  eventId,
  eventStatus,
}: {
  eventId: string
  eventStatus?: string | null
}) {
  const eventDone = eventStatus === "closed"
  const [selectedSessionId, setSelectedSessionId] = useState<string>("")
  const [filters, setFilters] = useState<RosterFilters>(noRosterFilters)
  const setFilter = (key: keyof RosterFilters) => (value: string) =>
    setFilters((current) => ({ ...current, [key]: value }))
  const sessionsQuery = useQuery({
    queryKey: ["attendanceSessions", eventId],
    queryFn: () => getAttendanceSessions(eventId),
  })
  const rosterQuery = useQuery({
    // With no session picked the Overview shares this key.
    queryKey: ["eventRoster", eventId, selectedSessionId, "details"],
    queryFn: () =>
      getEventRoster(eventId, selectedSessionId || undefined, true),
    // "Live": new scans appear without a reload (paused while the tab is hidden).
    refetchInterval: 15_000,
  })
  const fullRoster: SessionRosterEntry[] = rosterQuery.data ?? []
  const roster = eventDone
    ? fullRoster
    : fullRoster.filter((entry) => entry.attendance_status)
  const filteredRoster = roster.filter((entry) => rosterMatches(entry, filters))
  const rows = filteredRoster.map(rowFromRoster)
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
      cardTitle="name"
      title="Live Roster"
      description={
        eventDone
          ? "Registered attendees and their attendance. Those who were not scanned are marked Absent."
          : "Attendees as they are scanned. Those who are not scanned are marked Absent once the event is closed."
      }
      filters={
        <div className="flex flex-col gap-3">
          <div className="grid min-w-0 gap-3 sm:grid-cols-2 lg:grid-cols-4 2xl:grid-cols-[2fr_repeat(4,minmax(0,1fr))]">
            <FilterSearch
              className="sm:col-span-2 lg:col-span-4 2xl:col-span-1"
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
                [
                  ...(eventDone ? ["Absent"] : []),
                  ...roster.map(attendanceText),
                ],
                "All attendance",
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
                { value: "all", label: "All" },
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
      data={rosterQuery.isLoading || rosterQuery.isError ? [] : rows}
      selection={rosterSelection}
      emptyTitle={
        roster.length === 0
          ? eventDone
            ? "No attendees yet"
            : "No one scanned yet"
          : "No attendees match your filters"
      }
      emptyDescription={
        roster.length === 0
          ? eventDone || fullRoster.length === 0
            ? "No attendees have been registered for this event."
            : "Attendees appear here as they are scanned."
          : "Try a different search or filter."
      }
      emptyAction={
        roster.length > 0 && hasFilters ? (
          <ResetFiltersButton onClick={resetFilters} />
        ) : fullRoster.length === 0 && !rosterQuery.isLoading ? (
          <Button asChild>
            <Link to="/events/$eventId/registration" params={{ eventId }}>
              Register attendees
            </Link>
          </Button>
        ) : undefined
      }
    />
  )
}
