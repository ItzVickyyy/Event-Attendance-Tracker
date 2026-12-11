import { createFileRoute, Outlet, useRouterState } from "@tanstack/react-router"
import { ClassRepresentativeRecordsWorkspace } from "@/components/ClassRepresentative/RecordsWorkspace"
import { RecordsWorkspace } from "@/components/Records/RecordsWorkspace"
import useAuth from "@/hooks/useAuth"

export const Route = createFileRoute("/_layout/records")({
  component: Records,
  head: () => ({
    meta: [{ title: "Attendance Records - Event Attendance Tracker" }],
  }),
})

function Records() {
  const { user } = useAuth()
  const pathname = useRouterState({
    select: (state) => state.location.pathname,
  })
  if (user?.role === "class_representative")
    return <ClassRepresentativeRecordsWorkspace />
  // /records/incomplete, /records/history and /records/export are child routes.
  if (pathname.replace(/\/$/, "") !== "/records") return <Outlet />
  return <RecordsWorkspace />
}
