import { createFileRoute, Outlet, useRouterState } from "@tanstack/react-router"
import { ClassRepresentativeSectionWorkspace } from "@/components/ClassRepresentative/SectionWorkspace"
import SectionList from "@/components/Sections/SectionList"
import { StudentSearch } from "@/components/Sections/StudentSearch"
import useAuth from "@/hooks/useAuth"

export const Route = createFileRoute("/_layout/sections")({
  component: Sections,
  head: () => ({ meta: [{ title: "Students - Event Attendance Tracker" }] }),
})

function Sections() {
  const { user } = useAuth()
  const pathname = useRouterState({
    select: (state) => state.location.pathname,
  })
  if (user?.role === "class_representative")
    return <ClassRepresentativeSectionWorkspace />
  if (pathname !== "/sections") return <Outlet />

  return (
    <div className="space-y-8">
      <header>
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
          Students
        </h1>
      </header>
      <StudentSearch />
      <SectionList />
    </div>
  )
}
