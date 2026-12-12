import { useQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { AlertCircle, ArrowLeft, ScanLine } from "lucide-react"
import type { EventPublic } from "@/client"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { AddWalkIn } from "./AddWalkIn"
import { scanBlockedReason } from "./EventActions"
import { EventHeroCard } from "./EventHeroCard"
import { EventRosterPanel } from "./EventRosterPage"

function BackToEvents() {
  return (
    <div>
      <Button variant="ghost" size="sm" className="-ml-2" asChild>
        <Link to="/events">
          <ArrowLeft />
          Back to Events
        </Link>
      </Button>
    </div>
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
  const event = query.data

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

  const scanBlocked = scanBlockedReason(event.status || "draft")

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <BackToEvents />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
            Event Information
          </h1>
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

      <EventHeroCard event={event} eventId={eventId} />

      <EventRosterPanel eventId={eventId} eventStatus={event.status} />
    </div>
  )
}
