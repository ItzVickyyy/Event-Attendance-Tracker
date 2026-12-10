import { createFileRoute, redirect } from "@tanstack/react-router"

// Attendance Corrections moved to the Corrections tab of Records.
export const Route = createFileRoute("/_layout/administration/attendance")({
  beforeLoad: () => {
    try {
      sessionStorage.setItem("records-page-tab", "corrections")
    } catch {
      // Storage may be unavailable; Records opens on its first tab.
    }
    throw redirect({ to: "/records" })
  },
})
