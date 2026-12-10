import { createFileRoute, redirect } from "@tanstack/react-router"

// Student details open in a pop-up on the students list; an old link to the
// page lands on that list.
export const Route = createFileRoute(
  "/_layout/sections/$sectionId/students/$studentId",
)({
  beforeLoad: ({ params }) => {
    throw redirect({
      to: "/sections/$sectionId/students",
      params: { sectionId: params.sectionId },
      replace: true,
    })
  },
})
