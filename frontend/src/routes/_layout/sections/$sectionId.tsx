import {
  createFileRoute,
  Navigate,
  Outlet,
  useRouterState,
} from "@tanstack/react-router"

// There is no details page: a section opens on its students.
export const Route = createFileRoute("/_layout/sections/$sectionId")({
  component: SectionRoute,
  head: () => ({
    meta: [{ title: "Students - Event Attendance Tracker" }],
  }),
})

function SectionRoute() {
  const { sectionId } = Route.useParams()
  const pathname = useRouterState({
    select: (state) => state.location.pathname,
  })
  const pathSegments = pathname.split("/").filter(Boolean)
  if (pathSegments.length > 2) return <Outlet />
  return (
    <Navigate
      to="/sections/$sectionId/students"
      params={{ sectionId }}
      replace
    />
  )
}
