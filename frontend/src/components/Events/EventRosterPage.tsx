import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import type { ColumnDef } from "@tanstack/react-table"
import { ArrowLeft, Search, UserPlus } from "lucide-react"
import { useState } from "react"
import {
  AttendeesService,
  EventRegistrationsService,
  EventsService,
  PeopleService,
} from "@/client"
import { DataTable } from "@/components/Common/DataTable"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  type AttendanceSession,
  getAttendanceSessions,
  getEventRoster,
  type SessionRosterEntry,
} from "@/data/attendanceSessions"
import { eventRosterRelatedQueryKeys } from "@/lib/eventRosterQueryKeys"

const lateText = (entry: SessionRosterEntry) =>
  entry.is_late ? "Late" : entry.attendance_status ? "On time" : "—"

const scanText = (entry: SessionRosterEntry) =>
  entry.scan_method ??
  (entry.credentials?.some((credential) => credential.is_active)
    ? "Credential ready"
    : "—")

const rosterColumns: ColumnDef<SessionRosterEntry>[] = [
  {
    accessorKey: "person_name",
    header: "Name",
    cell: ({ row }) => (
      <span className="font-medium">{row.original.person_name}</span>
    ),
  },
  {
    id: "student_number",
    header: "Student Number",
    accessorFn: (row) => row.student_number ?? "Walk-in",
  },
  { accessorKey: "registration_status", header: "Registration" },
  {
    id: "attendance",
    header: "Attendance",
    accessorFn: (row) => row.attendance_status ?? "Absent",
  },
  { id: "late", header: "Late", accessorFn: lateText },
  { id: "scan", header: "Scan", accessorFn: scanText },
]

// Export and Print of the ticked roster rows. Credential values stay out.
const rosterSelection = {
  getRowId: (row: SessionRosterEntry) => row.attendee_id,
  getRowLabel: (row: SessionRosterEntry) => row.person_name,
  csvName: "event-roster",
  csvRows: (rows: SessionRosterEntry[]) => [
    ["Name", "Student number", "Registration", "Attendance", "Late", "Scan"],
    ...rows.map((row) => [
      row.person_name,
      row.student_number ?? "Walk-in",
      row.registration_status,
      row.attendance_status ?? "Absent",
      lateText(row),
      scanText(row),
    ]),
  ],
}

export function EventRosterPage({ eventId }: { eventId: string }) {
  const queryClient = useQueryClient()
  const [firstName, setFirstName] = useState("")
  const [lastName, setLastName] = useState("")
  const [contact, setContact] = useState("")
  const [selectedSessionId, setSelectedSessionId] = useState<string>("")
  const [rosterSearch, setRosterSearch] = useState("")
  const eventQuery = useQuery({
    queryKey: ["event", eventId],
    queryFn: () => EventsService.readEvent({ path: { event_id: eventId } }),
  })
  const sessionsQuery = useQuery({
    queryKey: ["attendanceSessions", eventId],
    queryFn: () => getAttendanceSessions(eventId),
  })
  const rosterQuery = useQuery({
    queryKey: ["eventRoster", eventId, selectedSessionId],
    queryFn: () => getEventRoster(eventId, selectedSessionId || undefined),
  })
  const walkIn = useMutation({
    meta: { skipGlobalInvalidation: true },
    mutationFn: async () => {
      const person = await PeopleService.createPerson({
        body: {
          first_name: firstName.trim(),
          last_name: lastName.trim(),
          contact_number: contact.trim() || null,
        },
      })
      const attendee = await AttendeesService.createAttendee({
        body: { person_id: person.data.id, attendee_type: "guest" },
      })
      return EventRegistrationsService.registrationsCreateEventRegistration({
        body: {
          event_id: eventId,
          attendee_id: attendee.data.id,
          registration_status: "registered",
        },
      })
    },
    onSuccess: async () => {
      setFirstName("")
      setLastName("")
      setContact("")
      await Promise.all(
        eventRosterRelatedQueryKeys(eventId).map((queryKey) =>
          queryClient.invalidateQueries({ queryKey }),
        ),
      )
    },
  })
  const event = eventQuery.data?.data
  const roster: SessionRosterEntry[] = rosterQuery.data ?? []
  const normalizedRosterSearch = rosterSearch.trim().toLocaleLowerCase()
  const filteredRoster = roster.filter((entry) =>
    [entry.person_name, entry.student_number ?? ""]
      .join(" ")
      .toLocaleLowerCase()
      .includes(normalizedRosterSearch),
  )
  const sessions: AttendanceSession[] = sessionsQuery.data ?? []
  if (eventQuery.isLoading)
    return (
      <Card>
        <CardContent className="py-12 text-center text-sm text-muted-foreground">
          Loading event…
        </CardContent>
      </Card>
    )
  if (!event)
    return (
      <Card>
        <CardContent className="py-12 text-center">
          <p className="font-medium">Event not found.</p>
          <Button className="mt-4" variant="outline" asChild>
            <Link to="/events">
              <ArrowLeft />
              Back to events
            </Link>
          </Button>
        </CardContent>
      </Card>
    )
  return (
    <div className="space-y-6">
      <header>
        <Button variant="ghost" size="sm" asChild>
          <Link to="/events/$eventId" params={{ eventId }}>
            <ArrowLeft />
            Event Details
          </Link>
        </Button>
        <p className="mt-4 text-sm text-muted-foreground">Roster</p>
        <h1 className="text-2xl font-semibold tracking-tight">
          {event.event_name}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Generated attendee population for this event.
        </p>
      </header>
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Manual Walk-In</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-3">
          <div>
            <Label htmlFor="walkin-first">First name</Label>
            <Input
              id="walkin-first"
              value={firstName}
              onChange={(e) => setFirstName(e.target.value)}
            />
          </div>
          <div>
            <Label htmlFor="walkin-last">Last name</Label>
            <Input
              id="walkin-last"
              value={lastName}
              onChange={(e) => setLastName(e.target.value)}
            />
          </div>
          <div>
            <Label htmlFor="walkin-contact">Contact (optional)</Label>
            <Input
              id="walkin-contact"
              value={contact}
              onChange={(e) => setContact(e.target.value)}
            />
          </div>
          <div className="sm:col-span-3">
            <Button
              disabled={
                !firstName.trim() || !lastName.trim() || walkIn.isPending
              }
              onClick={() => walkIn.mutate()}
            >
              <UserPlus />
              {walkIn.isPending ? "Adding…" : "Add walk-in"}
            </Button>
            {walkIn.isSuccess && (
              <p className="mt-2 text-sm text-muted-foreground">
                Walk-in added to this event.
              </p>
            )}
            {walkIn.isError && (
              <p className="mt-2 text-sm text-destructive">
                Unable to add walk-in.
              </p>
            )}
          </div>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            Live Roster ({filteredRoster.length})
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="relative min-w-0 flex-1">
              <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                aria-label="Search event roster"
                placeholder="Search by attendee name or student number"
                value={rosterSearch}
                onChange={(event) => setRosterSearch(event.target.value)}
                className="pl-9"
              />
            </div>
            <select
              className="h-10 rounded-md border bg-background px-3 text-sm"
              value={selectedSessionId}
              onChange={(e) => setSelectedSessionId(e.target.value)}
            >
              <option value="">All sessions</option>
              {sessions.map((session) => (
                <option key={session.id} value={session.id}>
                  {session.name} · {session.session_date}
                </option>
              ))}
            </select>
            {selectedSessionId && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => rosterQuery.refetch()}
              >
                Refresh
              </Button>
            )}
          </div>
          {rosterQuery.isLoading ? (
            <p className="py-8 text-center text-sm text-muted-foreground">
              Loading roster…
            </p>
          ) : rosterQuery.isError ? (
            <div className="py-8 text-center">
              <p className="font-medium">Unable to load roster.</p>
              <Button
                className="mt-3"
                variant="outline"
                size="sm"
                onClick={() => rosterQuery.refetch()}
              >
                Retry
              </Button>
            </div>
          ) : (
            <DataTable
              columns={rosterColumns}
              data={filteredRoster}
              selection={rosterSelection}
              emptyTitle={
                roster.length === 0
                  ? "No attendees yet"
                  : "No attendees match your search"
              }
              emptyDescription={
                roster.length === 0
                  ? "No attendees have been registered for this event."
                  : "Try a different name or student number."
              }
            />
          )}
        </CardContent>
      </Card>
    </div>
  )
}
