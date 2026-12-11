import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { ArrowLeft, CalendarClock } from "lucide-react"
import { useMemo } from "react"
import { toast } from "sonner"
import { type EventPublic, EventsService } from "@/client"
import { DataTable } from "@/components/Common/DataTable"
import { ErrorState, LoadingState } from "@/components/Common/FeedbackState"
import { AddSession } from "@/components/Events/AddSession"
import { sessionColumns } from "@/components/Events/sessionColumns"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import {
  type AttendanceSession,
  activateAttendanceSession,
  closeAttendanceSession,
  getAttendanceSessions,
} from "@/data/attendanceSessions"
import { errorMessage } from "@/lib/errorMessage"
import { eventSessionRelatedQueryKeys } from "@/lib/eventRosterQueryKeys"

function BackToEvents() {
  return (
    <Button variant="ghost" className="min-h-11" asChild>
      <Link to="/events">
        <ArrowLeft />
        Back to events
      </Link>
    </Button>
  )
}

export function EventSessionsPage({ eventId }: { eventId: string }) {
  const queryClient = useQueryClient()
  const eventQuery = useQuery({
    queryKey: ["event", eventId],
    queryFn: () => EventsService.readEvent({ path: { event_id: eventId } }),
  })
  const sessionsQuery = useQuery({
    queryKey: ["attendanceSessions", eventId],
    queryFn: () => getAttendanceSessions(eventId),
  })
  const eventResponse = eventQuery.data as unknown as
    | { data?: EventPublic }
    | EventPublic
    | undefined
  const event =
    eventResponse && "event_name" in eventResponse
      ? eventResponse
      : eventResponse?.data
  const sessions = sessionsQuery.data ?? []

  const change = useMutation({
    meta: { skipGlobalInvalidation: true },
    mutationFn: async ({
      session,
      action,
    }: {
      session: AttendanceSession
      action: "activate" | "close"
    }) => {
      if (action === "activate") await activateAttendanceSession(session.id)
      else await closeAttendanceSession(session.id)
    },
    onSuccess: async (_data, { action }) => {
      toast.success(
        action === "activate" ? "Session is now active" : "Session closed",
      )
      await Promise.all(
        eventSessionRelatedQueryKeys(eventId).map((queryKey) =>
          queryClient.invalidateQueries({ queryKey }),
        ),
      )
    },
    onError: (error, { action }) => {
      toast.error(
        errorMessage(
          error,
          action === "activate"
            ? "Failed to activate session"
            : "Failed to close session",
        ),
      )
    },
  })

  const columns = useMemo(
    () =>
      sessionColumns({
        busy: change.isPending,
        onActivate: (session) => change.mutate({ session, action: "activate" }),
        onClose: (session) => change.mutate({ session, action: "close" }),
      }),
    [change.isPending, change.mutate],
  )

  if (eventQuery.isLoading)
    return (
      <Card>
        <CardContent className="py-12 text-center text-sm text-muted-foreground">
          Loading event…
        </CardContent>
      </Card>
    )
  if (eventQuery.isError)
    return (
      <Card>
        <CardContent className="space-y-3 py-12 text-center">
          <div role="alert">
            <p className="font-medium text-destructive">
              Unable to load event details.
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              Check your connection and try again.
            </p>
          </div>
          <div className="flex justify-center gap-2">
            <Button
              type="button"
              variant="outline"
              className="min-h-11"
              onClick={() => eventQuery.refetch()}
            >
              Retry loading event
            </Button>
            <BackToEvents />
          </div>
        </CardContent>
      </Card>
    )
  if (!event)
    return (
      <Card>
        <CardContent className="py-12 text-center">
          <p className="font-medium">Event not found.</p>
          <div className="mt-4 flex justify-center">
            <BackToEvents />
          </div>
        </CardContent>
      </Card>
    )

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <Button variant="ghost" size="sm" className="-ml-2" asChild>
            <Link to="/events/$eventId" params={{ eventId }}>
              <ArrowLeft />
              Event Details
            </Link>
          </Button>
          <p className="mt-4 text-sm text-muted-foreground">
            Attendance Sessions
          </p>
          <h1 className="text-2xl font-semibold tracking-tight">
            {event.event_name}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Scanners use the active session. Only one session is active at a
            time.
          </p>
        </div>
        <AddSession
          eventId={eventId}
          eventDate={event.event_date}
          nextOrder={sessions.length}
        />
      </header>
      <DataTable
        title="Sessions"
        description="Create the scanning rounds for this event and choose which one is active."
        icon={CalendarClock}
        columns={columns}
        data={sessionsQuery.isLoading || sessionsQuery.isError ? [] : sessions}
        getRowKey={(session) => session.id}
        state={
          sessionsQuery.isLoading ? (
            <LoadingState title="Loading sessions…" />
          ) : sessionsQuery.isError ? (
            <ErrorState
              title="Unable to load sessions."
              description="Check your connection and try again."
              onRetry={() => sessionsQuery.refetch()}
            />
          ) : undefined
        }
        emptyTitle="No attendance sessions yet"
        emptyDescription="Add a session, then activate it so scanners can record attendance."
      />
    </div>
  )
}
