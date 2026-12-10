import { useQuery } from "@tanstack/react-query"
import { Link, useNavigate } from "@tanstack/react-router"
import type { ColumnDef } from "@tanstack/react-table"
import {
  ArrowLeft,
  Eye,
  Pencil,
  Plus,
  QrCode,
  Trash2,
  UsersRound,
} from "lucide-react"
import { useEffect, useState } from "react"
import {
  AcademicProgramsService,
  AcademicSectionsService,
  type StudentPublic,
  StudentsService,
} from "@/client"
import { DataTable } from "@/components/Common/DataTable"
import {
  FilterSearch,
  FilterSelect,
  ResetFiltersButton,
} from "@/components/Common/FilterControls"
import { RowActions } from "@/components/Common/RowActions"
import { statusTone } from "@/components/Common/statusStyles"
import { useSectionStudentTools } from "@/components/Sections/SectionStudentTools"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { STUDENT_SEARCH_PAGE_SIZE } from "@/lib/studentPagination"

const PAGE_SIZE = STUDENT_SEARCH_PAGE_SIZE

const STATUS_OPTIONS = [
  { value: "all", label: "All statuses" },
  { value: "regular", label: "Regular" },
  { value: "irregular", label: "Irregular" },
] as const

const statusText = (student: StudentPublic) =>
  student.academic_status ? String(student.academic_status) : "—"

export function SectionStudentsPage({ sectionId }: { sectionId: string }) {
  const [page, setPage] = useState(0)
  const [search, setSearch] = useState("")
  const [debouncedSearch, setDebouncedSearch] = useState("")
  const [status, setStatus] = useState("all")
  const hasFilters = search.trim() !== "" || status !== "all"

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      setDebouncedSearch(search.trim())
    }, 250)
    return () => window.clearTimeout(timeout)
  }, [search])

  const sectionQuery = useQuery({
    queryKey: ["academicSection", sectionId],
    queryFn: () =>
      AcademicSectionsService.sectionsReadAcademicSection({
        path: { section_id: sectionId },
      }),
  })
  const programsQuery = useQuery({
    queryKey: ["academicPrograms", "section-students"],
    retry: false,
    queryFn: () =>
      AcademicProgramsService.programsReadAcademicPrograms({
        query: { skip: 0, limit: 100 },
      }),
  })
  const studentsQuery = useQuery({
    queryKey: ["students", "section", sectionId, debouncedSearch, status, page],
    queryFn: () =>
      StudentsService.readStudents({
        query: {
          section_id: sectionId,
          search: debouncedSearch || undefined,
          academic_status:
            status === "all" ? undefined : (status as "regular" | "irregular"),
          skip: page * PAGE_SIZE,
          limit: PAGE_SIZE,
        },
      }),
  })

  const section = sectionQuery.data?.data
  const program = section
    ? programsQuery.data?.data.data.find(
        (item) => item.id === section.program_id,
      )
    : undefined
  const navigate = useNavigate()
  // The section row the student tools expect (the roster rows carry the codes).
  const tools = useSectionStudentTools(
    section ? { ...section, program_code: program?.program_code } : null,
  )
  const students = studentsQuery.data?.data.data ?? []
  const count = studentsQuery.data?.data.count ?? 0
  const columns: ColumnDef<StudentPublic>[] = [
    {
      accessorKey: "student_number",
      header: "Student Number",
      cell: ({ row }) => (
        <span className="font-medium">{row.original.student_number}</span>
      ),
    },
    {
      id: "name",
      header: "Name",
      accessorFn: (row) => row.person_name ?? "Unknown",
      cell: ({ row }) => (
        <Link
          className="font-medium underline-offset-4 hover:underline"
          to="/sections/$sectionId/students/$studentId"
          params={{ sectionId, studentId: row.original.id }}
          search={{ from: "section" }}
        >
          {row.original.person_name ?? "Unknown"}
        </Link>
      ),
    },
    {
      id: "status",
      header: "Status",
      accessorFn: statusText,
      cell: ({ row }) =>
        row.original.academic_status ? (
          <Badge
            variant="outline"
            className={`capitalize ${statusTone(statusText(row.original))}`}
          >
            {statusText(row.original)}
          </Badge>
        ) : (
          <span className="text-muted-foreground">—</span>
        ),
    },
    {
      id: "actions",
      header: "Actions",
      cell: ({ row }) => (
        <RowActions
          name={row.original.person_name ?? row.original.student_number}
          actions={[
            {
              label: "View",
              title: "View details",
              variant: "tintTeal",
              icon: <Eye aria-hidden="true" />,
              onSelect: () =>
                navigate({
                  to: "/sections/$sectionId/students/$studentId",
                  params: { sectionId, studentId: row.original.id },
                  search: { from: "section" },
                }),
            },
            {
              label: "QR Code",
              title: "QR Code",
              variant: "tintViolet",
              icon: <QrCode aria-hidden="true" />,
              onSelect: () => void tools.openStudentQr(row.original),
            },
            {
              label: "Edit",
              title: "Edit student",
              variant: "tintBlue",
              icon: <Pencil aria-hidden="true" />,
              onSelect: () => void tools.openStudent(row.original),
            },
          ]}
          items={[
            {
              label: "Archive student",
              icon: <Trash2 aria-hidden="true" />,
              destructive: true,
              onSelect: () => tools.askArchive(row.original),
            },
          ]}
        />
      ),
    },
  ]

  if (sectionQuery.isLoading) {
    return (
      <Card>
        <CardContent className="py-12 text-center text-sm text-muted-foreground">
          Loading section…
        </CardContent>
      </Card>
    )
  }

  if (sectionQuery.isError || !section) {
    const sectionNotFound =
      sectionQuery.error instanceof Error &&
      /404|not found/i.test(sectionQuery.error.message)
    return (
      <Card>
        <CardContent className="py-12 text-center">
          <p className="font-medium">
            {sectionNotFound
              ? "Section not found."
              : "Unable to load section details."}
          </p>
          <p className="mt-1 text-sm text-muted-foreground">
            {sectionNotFound
              ? "The requested academic section could not be found."
              : "Check your connection and try again."}
          </p>
          <div className="mt-4 flex justify-center gap-2">
            {!sectionNotFound && (
              <Button
                variant="default"
                onClick={() => void sectionQuery.refetch()}
              >
                Retry loading section
              </Button>
            )}
            <Button variant="outline" asChild>
              <Link to="/sections">
                <ArrowLeft />
                Back to sections
              </Link>
            </Button>
          </div>
        </CardContent>
      </Card>
    )
  }

  return (
    <div className="space-y-6">
      <header className="space-y-3">
        <Button variant="ghost" size="sm" asChild>
          <Link to="/sections/$sectionId" params={{ sectionId }}>
            <ArrowLeft />
            Section Details
          </Link>
        </Button>
        <div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-sm text-muted-foreground">Students</p>
              <h1 className="text-2xl font-semibold tracking-tight">
                {section.section_name}
              </h1>
            </div>
            <Button
              variant="cta"
              size="cta"
              onClick={() => tools.setAddStudentOpen(true)}
            >
              <Plus />
              Add Student
            </Button>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            {programsQuery.isLoading ? (
              "Loading program details…"
            ) : programsQuery.isError ? (
              <span className="inline-flex flex-wrap items-center gap-2">
                Program details unavailable.
                <Button
                  variant="link"
                  size="sm"
                  className="h-auto p-0"
                  onClick={() => void programsQuery.refetch()}
                >
                  Retry program details
                </Button>
              </span>
            ) : program ? (
              `${program.program_code} · ${program.program_name}`
            ) : (
              "Program unavailable"
            )}{" "}
            · {section.academic_year}
          </p>
        </div>
      </header>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <UsersRound className="size-4" />
            Students in this section
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid min-w-0 gap-3 sm:grid-cols-2 xl:grid-cols-[2fr_1fr]">
            <FilterSearch
              className="sm:col-span-2 xl:col-span-1"
              ariaLabel="Filter students in section"
              value={search}
              onChange={(value) => {
                setSearch(value)
                setPage(0)
              }}
              placeholder="Search this section by student number or full name"
            />
            <FilterSelect
              id="section-students-status-filter"
              label="Status"
              value={status}
              onChange={(value) => {
                setStatus(value)
                setPage(0)
              }}
              options={STATUS_OPTIONS}
            />
          </div>
          {studentsQuery.isLoading ? (
            <p className="py-8 text-center text-sm text-muted-foreground">
              Loading students…
            </p>
          ) : studentsQuery.isError ? (
            <div className="py-8 text-center">
              <p className="font-medium">Unable to load students.</p>
              <Button
                className="mt-3"
                variant="outline"
                size="sm"
                onClick={() => studentsQuery.refetch()}
              >
                Retry
              </Button>
            </div>
          ) : (
            <DataTable
              columns={columns}
              data={students}
              emptyTitle="No students found"
              emptyDescription="Try a different filter."
              emptyAction={
                hasFilters ? (
                  <ResetFiltersButton
                    onClick={() => {
                      setSearch("")
                      setDebouncedSearch("")
                      setStatus("all")
                      setPage(0)
                    }}
                  />
                ) : undefined
              }
              manual={{
                total: count,
                pageIndex: page,
                pageSize: PAGE_SIZE,
                onPageChange: setPage,
              }}
              selection={{
                getRowId: (row) => row.id,
                getRowLabel: (row) => row.person_name ?? row.student_number,
                csvName: `${section.section_name}-students`,
                csvRows: (rows) => [
                  ["Student number", "Name", "Status"],
                  ...rows.map((row) => [
                    row.student_number,
                    row.person_name ?? "Unknown",
                    statusText(row),
                  ]),
                ],
              }}
            />
          )}
        </CardContent>
      </Card>
      {tools.dialogs}
    </div>
  )
}
