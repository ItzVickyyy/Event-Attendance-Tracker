import { createFileRoute, redirect } from "@tanstack/react-router"

// The roster is part of the event page (View) now.
export const Route = createFileRoute("/_layout/events/$eventId/roster")({
  beforeLoad: ({ params }) => {
    throw redirect({ to: "/events/$eventId", params })
  },
})
