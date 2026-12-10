import { createFileRoute, Outlet, useRouterState } from "@tanstack/react-router"
import { useEffect, useState } from "react"
import { ClassRepresentativeSectionWorkspace } from "@/components/ClassRepresentative/SectionWorkspace"
import SectionList from "@/components/Sections/SectionList"
import { StudentSearch } from "@/components/Sections/StudentSearch"
import useAuth from "@/hooks/useAuth"

export const Route = createFileRoute("/_layout/sections")({
  component: Sections,
  head: () => ({ meta: [{ title: "Students - Event Attendance Tracker" }] }),
})

const SEARCH_KEY = "students-page-search"

function readSavedSearch() {
  try {
    return sessionStorage.getItem(SEARCH_KEY) ?? ""
  } catch {
    return ""
  }
}

function Sections() {
  const { user } = useAuth()
  const pathname = useRouterState({
    select: (state) => state.location.pathname,
  })
  if (user?.role === "class_representative")
    return <ClassRepresentativeSectionWorkspace />
  if (pathname !== "/sections") return <Outlet />
  return <StudentsPage />
}

// One search box (in the sections table) looks for sections and students.
function StudentsPage() {
  const [search, setSearch] = useState(readSavedSearch)
  const [debouncedSearch, setDebouncedSearch] = useState(() =>
    readSavedSearch().trim(),
  )

  useEffect(() => {
    const timeout = window.setTimeout(
      () => setDebouncedSearch(search.trim()),
      250,
    )
    try {
      sessionStorage.setItem(SEARCH_KEY, search)
    } catch {
      // Storage may be unavailable; the search still works.
    }
    return () => window.clearTimeout(timeout)
  }, [search])

  return (
    <div className="space-y-8">
      <header>
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
          Students
        </h1>
      </header>
      <SectionList
        search={search}
        debouncedSearch={debouncedSearch}
        onSearchChange={setSearch}
      />
      <StudentSearch search={debouncedSearch} onSearchChange={setSearch} />
    </div>
  )
}
