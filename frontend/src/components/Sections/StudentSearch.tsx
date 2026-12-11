import { useQuery } from "@tanstack/react-query"
import { Link, useNavigate } from "@tanstack/react-router"
import type { ColumnDef } from "@tanstack/react-table"
import { Eye, Pencil, QrCode, Trash2, UsersRound } from "lucide-react"
import { useEffect, useRef, useState } from "react"
import { AcademicRegistryService, StudentsService } from "@/client"
import { DataTable } from "@/components/Common/DataTable"
import {
  FilterSearch,
  FilterSelect,
  ResetFiltersButton,
} from "@/components/Common/FilterControls"
import { RowActions } from "@/components/Common/RowActions"
import { statusTone } from "@/components/Common/statusStyles"
import { PAGE_SIZE_OPTIONS } from "@/components/Common/TablePagination"
import { useSectionStudentTools } from "@/components/Sections/SectionStudentTools"
import { StudentDetailsDialog } from "@/components/Sections/StudentDetailsDialog"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { useAcademicYear } from "@/context/AcademicYearContext"
import { STUDENT_SEARCH_PAGE_SIZE } from "@/lib/studentPagination"

const SEARCH_STATE_KEY = "section-students-global-search"

const STATUS_OPTIONS = [
  { value: "all", label: "All statuses" },
  { value: "regular", label: "Regular" },
  { value: "irregular", label: "Irregular" },
] as const

type SavedSearchState = {
  page: number
  pageSize: number
  sectionId: string
  status: string
}

const emptySearchState: SavedSearchState = {
  page: 0,
  pageSize: STUDENT_SEARCH_PAGE_SIZE,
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
      page: Number.isInteger(parsed.page) && parsed.page >= 0 ? parsed.page : 0,
      pageSize: PAGE_SIZE_OPTIONS.includes(parsed.pageSize)
        ? parsed.pageSize
        : STUDENT_SEARCH_PAGE_SIZE,
      sectionId:
        typeof parsed.sectionId === "string" ? parsed.sectionId : "all",
      status: typeof parsed.status === "string" ? parsed.status : "all",
    }
  } catch {
    return emptySearchState
  }
}

// The Students tab: every student in one server-paged table, with Search,
// Section and Status filters.
export function StudentSearch({
  search,
  rawSearch,
  onSearchChange,
}: {
  /** The search text, already trimmed and debounced. */
  search: string
  /** The search text as typed. */
  rawSearch: string
  onSearchChange: (value: string) => void
}) {
  const [initialState] = useState(readSavedSearchState)
  const [page, setPage] = useState(initialState.page)
  const [pageSize, setPageSize] = useState(initialState.pageSize)
  const [sectionId, setSectionId] = useState(initialState.sectionId)
  const [status, setStatus] = useState(initialState.status)
  const { activeAcademicYear } = useAcademicYear()
  const [viewing, setViewing] = useState<{
    sectionId: string
    studentId: string
  } | null>(null)
  // Edit, QR code and archive, shared with the section's students page. No
  // section is passed: these work on any student, and Add Student is not here.
  const tools = useSectionStudentTools(null)
  const navigate = useNavigate()
  const lastSearchRef = useRef(search)

  // A new search starts at the first page.
  useEffect(() => {
    if (search !== lastSearchRef.current) {
      lastSearchRef.current = search
      setPage(0)
    }
  }, [search])

  useEffect(() => {
    sessionStorage.setItem(
      SEARCH_STATE_KEY,
      JSON.stringify({ page, pageSize, sectionId, status }),
    )
  }, [page, pageSize, sectionId, status])

  const hasFilters =
    search.length > 0 || sectionId !== "all" || status !== "all"
  const resetFilters = () => {
    onSearchChange("")
    setSectionId("all")
    setStatus("all")
    setPage(0)
  }

  const query = useQuery({
    queryKey: [
      "students",
      "global-search",
      search,
      sectionId,
      status,
      page,
      pageSize,
    ],
    queryFn: () =>
      StudentsService.readStudents({
        query: {
          search: search || undefined,
          section_id: sectionId === "all" ? undefined : sectionId,
          academic_status:
            status === "all" ? undefined : (status as "regular" | "irregular"),
          skip: page * pageSize,
          limit: pageSize,
        },
      }),
  })
  // Loaded at once: the Section filter needs the list before anything is typed.
  const sectionsQuery = useQuery({
    queryKey: ["academicRegistrySections", "student-search"],
    queryFn: () => AcademicRegistryService.registryReadSections(),
  })

  type StudentRow = NonNullable<typeof query.data>["data"]["data"][number]
  const students = query.data?.data.data ?? []
  const count = query.data?.data.count ?? 0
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

  const yearLevels = new Map(
    sections.map((section) => [section.id, section.year_level]),
  )
  const yearLevelOf = (student: StudentRow) =>
    (student.section_id ? yearLevels.get(student.section_id) : undefined) ?? ""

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

  const columns: ColumnDef<StudentRow>[] = [
    {
      id: "student",
      header: "Student",
      cell: ({ row }) => (
        <div>
          <div className="font-medium">
            {row.original.section_id ? (
              <button
                type="button"
                className="text-left underline-offset-4 hover:underline"
                onClick={() =>
                  setViewing({
                    sectionId: row.original.section_id as string,
                    studentId: row.original.id,
                  })
                }
              >
                {row.original.person_name ?? "Unknown"}
              </button>
            ) : (
              (row.original.person_name ?? "Unknown")
            )}
          </div>
          <div className="font-mono text-xs text-muted-foreground">
            {row.original.student_number}
          </div>
        </div>
      ),
    },
    {
      id: "email",
      header: "Email",
      cell: ({ row }) => row.original.email || "—",
    },
    {
      id: "year_level",
      header: "Year Level",
      cell: ({ row }) => yearLevelOf(row.original) || "—",
    },
    {
      id: "section",
      header: "Section",
      cell: ({ row }) =>
        row.original.section_id ? (
          <Link
            className="font-medium underline-offset-4 hover:underline"
            to="/sections/$sectionId/students"
            params={{ sectionId: row.original.section_id }}
          >
            {sectionNames.get(row.original.section_id) ??
              (sectionsQuery.isLoading
                ? "Loading section…"
                : "Section unavailable")}
          </Link>
        ) : (
          "—"
        ),
    },
    {
      id: "status",
      header: "Status",
      cell: ({ row }) => {
        const value = row.original.academic_status
          ? String(row.original.academic_status)
          : ""
        return value ? (
          <Badge variant="outline" className={statusTone(value)}>
            {value.charAt(0).toUpperCase() + value.slice(1)}
          </Badge>
        ) : (
          "—"
        )
      },
    },
    {
      id: "actions",
      header: "Actions",
      cell: ({ row }) =>
        row.original.section_id ? (
          <RowActions
            name={row.original.person_name ?? row.original.student_number}
            actions={[
              {
                label: "View",
                title: "View details",
                variant: "tintTeal",
                icon: <Eye aria-hidden="true" />,
                onSelect: () =>
                  setViewing({
                    sectionId: row.original.section_id as string,
                    studentId: row.original.id,
                  }),
              },
              {
                label: "Edit",
                title: "Edit student",
                variant: "tintBlue",
                icon: <Pencil aria-hidden="true" />,
                onSelect: () => void tools.openStudent(row.original),
              },
              {
                label: "QR Code",
                title: "QR Code",
                variant: "tintViolet",
                icon: <QrCode aria-hidden="true" />,
                onSelect: () => void tools.openStudentQr(row.original),
              },
            ]}
            items={[
              {
                label: "Open section",
                icon: <UsersRound aria-hidden="true" />,
                onSelect: () =>
                  navigate({
                    to: "/sections/$sectionId/students",
                    params: { sectionId: row.original.section_id as string },
                  }),
              },
              {
                label: "Archive student",
                icon: <Trash2 aria-hidden="true" />,
                destructive: true,
                onSelect: () => tools.askArchive(row.original),
              },
            ]}
          />
        ) : (
          <span className="text-xs text-muted-foreground">No section</span>
        ),
    },
  ]

  return (
    <>
      <DataTable
        columns={columns}
        data={students}
        getRowKey={(student) => student.id}
        selection={{
          getRowId: (student) => student.id,
          getRowLabel: (student) =>
            student.person_name ?? student.student_number,
          csvName: "students",
          csvRows: (rows) => [
            [
              "Student number",
              "Name",
              "Email",
              "Year level",
              "Section",
              "Status",
            ],
            ...rows.map((student) => [
              student.student_number,
              student.person_name ?? "Unknown",
              student.email ?? "",
              yearLevelOf(student),
              student.section_id
                ? (sectionNames.get(student.section_id) ?? "")
                : "",
              student.academic_status ? String(student.academic_status) : "—",
            ]),
          ],
        }}
        manual={{
          total: count,
          pageIndex: page,
          pageSize,
          onPageChange: setPage,
          onPageSizeChange: (size) => {
            setPageSize(size)
            setPage(0)
          },
        }}
        filters={
          <div className="grid min-w-0 gap-3 sm:grid-cols-2 xl:grid-cols-[2fr_repeat(2,minmax(0,1fr))]">
            <FilterSearch
              className="sm:col-span-2 xl:col-span-1"
              ariaLabel="Search students"
              value={rawSearch}
              onChange={onSearchChange}
              placeholder="Student number or name"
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
        }
        state={
          query.isLoading ? (
            <p className="py-12 text-center text-sm text-muted-foreground">
              Loading students…
            </p>
          ) : query.isError ? (
            <div className="flex flex-col items-center gap-3 py-12 text-center">
              <p>Unable to load students.</p>
              <Button variant="outline" onClick={() => query.refetch()}>
                Retry
              </Button>
            </div>
          ) : undefined
        }
        emptyTitle={hasFilters ? "No students match." : "No students found"}
        emptyDescription={
          hasFilters
            ? "Try other words, or clear the filters."
            : "Import students or add one to a section to see them here."
        }
        emptyAction={
          hasFilters ? <ResetFiltersButton onClick={resetFilters} /> : undefined
        }
      />
      {viewing ? (
        <StudentDetailsDialog
          sectionId={viewing.sectionId}
          studentId={viewing.studentId}
          onClose={() => setViewing(null)}
        />
      ) : null}
      {tools.dialogs}
    </>
  )
}
