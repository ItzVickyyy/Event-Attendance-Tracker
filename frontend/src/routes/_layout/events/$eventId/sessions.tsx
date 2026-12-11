import { createFileRoute } from "@tanstack/react-router"
import { EventSessionsPage } from "@/components/Events/EventSessionsPage"

export const Route = createFileRoute("/_layout/events/$eventId/sessions")({
  component: RouteComponent,
})
function RouteComponent() {
  const { eventId } = Route.useParams()
  return <EventSessionsPage eventId={eventId} />
}
