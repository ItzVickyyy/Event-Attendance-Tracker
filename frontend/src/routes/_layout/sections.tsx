import { createFileRoute, Outlet, useRouterState } from "@tanstack/react-router"
import { useEffect, useState } from "react"
import { ClassRepresentativeSectionWorkspace } from "@/components/ClassRepresentative/SectionWorkspace"
import { TabBand } from "@/components/Common/TabBand"
import SectionList from "@/components/Sections/SectionList"
import { StudentSearch } from "@/components/Sections/StudentSearch"
import useAuth from "@/hooks/useAuth"

export const Route = createFileRoute("/_layout/sections")({
  component: Sections,
  head: () => ({ meta: [{ title: "Students - Event Attendance Tracker" }] }),
})

const SEARCH_KEY = "students-page-search"
const TAB_KEY = "students-page-tab"

const TABS = [
  { id: "sections", label: "Sections" },
  { id: "students", label: "Students" },
] as const
type Tab = (typeof TABS)[number]["id"]

function readSavedTab(): Tab {
  try {
    return sessionStorage.getItem(TAB_KEY) === "students"
      ? "students"
      : "sections"
  } catch {
    return "sections"
  }
}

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

// One card with two tabs; only one table and one search box show at a time.
function StudentsPage() {
  const [tab, setTab] = useState<Tab>(readSavedTab)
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

  const changeTab = (next: Tab) => {
    setTab(next)
    try {
      sessionStorage.setItem(TAB_KEY, next)
    } catch {
      // Storage may be unavailable; the tab still changes.
    }
  }
  const tabs = (
    <TabBand
      label="Students page views"
      tabs={TABS}
      value={tab}
      onChange={changeTab}
    />
  )

  return (
    <div className="space-y-8">
      <header>
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
          Students
        </h1>
      </header>
      {tab === "sections" ? (
        <SectionList
          search={search}
          debouncedSearch={debouncedSearch}
          onSearchChange={setSearch}
          tabs={tabs}
        />
      ) : (
        <StudentSearch
          search={debouncedSearch}
          rawSearch={search}
          onSearchChange={setSearch}
          tabs={tabs}
        />
      )}
    </div>
  )
}
