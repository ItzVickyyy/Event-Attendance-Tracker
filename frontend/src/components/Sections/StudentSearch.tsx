import { useQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { useEffect, useRef, useState } from "react"
import { AcademicRegistryService, StudentsService } from "@/client"
import {
  FilterSearch,
  FilterSelect,
  ResetFiltersButton,
} from "@/components/Common/FilterControls"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { useAcademicYear } from "@/context/AcademicYearContext"
import { STUDENT_SEARCH_PAGE_SIZE } from "@/lib/studentPagination"

const PAGE_SIZE = STUDENT_SEARCH_PAGE_SIZE
const SEARCH_STATE_KEY = "section-students-global-search"

const STATUS_OPTIONS = [
  { value: "all", label: "All statuses" },
  { value: "regular", label: "Regular" },
  { value: "irregular", label: "Irregular" },
] as const

type SavedSearchState = {
  search: string
  submitted: string
  page: number
  sectionId: string
  status: string
}

const emptySearchState: SavedSearchState = {
  search: "",
  submitted: "",
  page: 0,
  sectionId: "all",
  status: "all",
}

function readSavedSearchState(): SavedSearchState {
  if (typeof window === "undefined") return emptySearchState
  try {
    const saved = sessionStorage.getItem(SEARCH_STATE_KEY)
    if (!saved) return emptySearchState
    const parsed = JSON.parse(saved)
    return {
      search: typeof parsed.search === "string" ? parsed.search : "",
      submitted: typeof parsed.submitted === "string" ? parsed.submitted : "",
      page: Number.isInteger(parsed.page) && parsed.page >= 0 ? parsed.page : 0,
      sectionId:
        typeof parsed.sectionId === "string" ? parsed.sectionId : "all",
      status: typeof parsed.status === "string" ? parsed.status : "all",
    }
  } catch {
    return emptySearchState
  }
}

export function StudentSearch() {
  const [initialState] = useState(readSavedSearchState)
  const [search, setSearch] = useState(initialState.search)
  const [submitted, setSubmitted] = useState(initialState.submitted)
  const [page, setPage] = useState(initialState.page)
  const [sectionId, setSectionId] = useState(initialState.sectionId)
  const [status, setStatus] = useState(initialState.status)
  const { activeAcademicYear } = useAcademicYear()
  const lastSubmittedRef = useRef(initialState.submitted)

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      const nextSearch = search.trim()
      if (nextSearch !== lastSubmittedRef.current) {
        lastSubmittedRef.current = nextSearch
        setSubmitted(nextSearch)
        setPage(0)
      }
    }, 250)
    return () => window.clearTimeout(timeout)
  }, [search])

  useEffect(() => {
    sessionStorage.setItem(
      SEARCH_STATE_KEY,
      JSON.stringify({ search, submitted, page, sectionId, status }),
    )
  }, [search, submitted, page, sectionId, status])

  // Results show as soon as there is a word or a filter to look for.
  const looking =
    submitted.length > 0 || sectionId !== "all" || status !== "all"
  const hasFilters =
    search.trim() !== "" || sectionId !== "all" || status !== "all"
  const resetFilters = () => {
    setSearch("")
    setSubmitted("")
    lastSubmittedRef.current = ""
    setSectionId("all")
    setStatus("all")
    setPage(0)
  }

  const query = useQuery({
    queryKey: ["students", "global-search", submitted, sectionId, status, page],
    queryFn: () =>
      StudentsService.readStudents({
        query: {
          search: submitted || undefined,
          section_id: sectionId === "all" ? undefined : sectionId,
          academic_status:
            status === "all" ? undefined : (status as "regular" | "irregular"),
          skip: page * PAGE_SIZE,
          limit: PAGE_SIZE,
        },
      }),
    enabled: looking,
  })
  // Loaded at once: the Section filter needs the list before anything is typed.
  const sectionsQuery = useQuery({
    queryKey: ["academicRegistrySections", "student-search"],
    queryFn: () => AcademicRegistryService.registryReadSections(),
  })

  const students = query.data?.data.data ?? []
  const count = query.data?.data.count ?? 0
  const totalPages = Math.max(1, Math.ceil(count / PAGE_SIZE))
  const sections = sectionsQuery.data?.data.data ?? []
  const sectionNames = new Map(
    sections.map((section) => {
      const programCode = section.program_code?.trim() ?? ""
      const majorCode = section.major_code?.trim() ?? ""
      const sectionCode =
        section.section_code?.trim() || section.section_name.trim()
      const prefix = [programCode, majorCode].filter(Boolean).join(" ")
      const alreadyFormatted =
        prefix.length > 0 &&
        (sectionCode.toLocaleUpperCase() === prefix.toLocaleUpperCase() ||
          sectionCode
            .toLocaleUpperCase()
            .startsWith(`${prefix.toLocaleUpperCase()} `))

      return [
        section.id,
        alreadyFormatted || !prefix ? sectionCode : `${prefix} ${sectionCode}`,
      ]
    }),
  )

  // The Section filter offers the selected academic year's sections.
  const sectionOptions = [
    { value: "all", label: "All sections" },
    ...sections
      .filter(
        (section) =>
          !activeAcademicYear ||
          section.academic_year_id === activeAcademicYear.id,
      )
      .map((section) => ({
        value: section.id,
        label: sectionNames.get(section.id) ?? section.section_name,
      }))
      .sort((a, b) =>
        a.label.localeCompare(b.label, undefined, { numeric: true }),
      ),
  ]

  return (
    <Card>
      <CardContent className="space-y-4">
        <div className="grid min-w-0 gap-3 sm:grid-cols-2 xl:grid-cols-[2fr_repeat(2,minmax(0,1fr))]">
          <FilterSearch
            className="sm:col-span-2 xl:col-span-1"
            ariaLabel="Search students"
            value={search}
            onChange={setSearch}
            placeholder="Search by student number or full name"
          />
          <FilterSelect
            id="student-search-section-filter"
            label="Section"
            value={sectionId}
            onChange={(value) => {
              setSectionId(value)
              setPage(0)
            }}
            options={sectionOptions}
          />
          <FilterSelect
            id="student-search-status-filter"
            label="Status"
            value={status}
            onChange={(value) => {
              setStatus(value)
              setPage(0)
            }}
            options={STATUS_OPTIONS}
          />
        </div>
        {query.isLoading && (
          <p className="text-sm text-muted-foreground">Searching…</p>
        )}
        {query.isError && (
          <div className="space-y-2">
            <p className="text-sm font-medium">Unable to search students.</p>
            <Button variant="outline" size="sm" onClick={() => query.refetch()}>
              Retry
            </Button>
          </div>
        )}
        {!query.isLoading &&
          !query.isError &&
          looking &&
          students.length === 0 && (
            <div className="flex flex-wrap items-center gap-3">
              <p className="text-sm text-muted-foreground">
                No students match your search.
              </p>
              {hasFilters ? (
                <ResetFiltersButton onClick={resetFilters} />
              ) : null}
            </div>
          )}
        {students.length > 0 && (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Student Number</TableHead>
                <TableHead>Name</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Section</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {students.map((student) => (
                <TableRow key={student.id}>
                  <TableCell className="font-medium">
                    {student.student_number}
                  </TableCell>
                  <TableCell>{student.person_name ?? "Unknown"}</TableCell>
                  <TableCell>
                    {student.academic_status
                      ? String(student.academic_status)
                      : "—"}
                  </TableCell>
                  <TableCell>
                    {student.section_id ? (
                      <Link
                        className="underline underline-offset-4"
                        to="/sections/$sectionId"
                        params={{ sectionId: student.section_id }}
                      >
                        {sectionNames.get(student.section_id) ??
                          (sectionsQuery.isLoading
                            ? "Loading section…"
                            : "Section unavailable")}
                      </Link>
                    ) : (
                      "No section assigned"
                    )}
                  </TableCell>
                  <TableCell className="text-right">
                    {student.section_id ? (
                      <Button variant="ghost" size="sm" asChild>
                        <Link
                          to="/sections/$sectionId/students/$studentId"
                          params={{
                            sectionId: student.section_id,
                            studentId: student.id,
                          }}
                          search={{ from: "search" }}
                        >
                          View details
                        </Link>
                      </Button>
                    ) : (
                      <span className="text-xs text-muted-foreground">
                        No section
                      </span>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
        {query.data && count > 0 && (
          <div className="flex flex-col gap-3 border-t pt-4 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
            <span>
              Showing {page * PAGE_SIZE + 1}–
              {Math.min((page + 1) * PAGE_SIZE, count)} of {count} matching
              students
            </span>
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={page === 0 || query.isFetching}
                onClick={() => setPage((value) => Math.max(0, value - 1))}
              >
                Previous
              </Button>
              <span className="flex items-center px-2">
                Page {page + 1} of {totalPages}
              </span>
              <Button
                variant="outline"
                size="sm"
                disabled={page + 1 >= totalPages || query.isFetching}
                onClick={() => setPage((value) => value + 1)}
              >
                Next
              </Button>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
