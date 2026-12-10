import { useQuery } from "@tanstack/react-query"
import { Link, useNavigate } from "@tanstack/react-router"
import type { ColumnDef } from "@tanstack/react-table"
import {
  AlertCircle,
  ArrowLeft,
  CircleCheck,
  Eye,
  Pencil,
  Plus,
  QrCode,
  Trash2,
  TriangleAlert,
  UsersRound,
} from "lucide-react"
import { useEffect, useState } from "react"
import {
  AcademicProgramsService,
  AcademicRegistryService,
  AcademicSectionsService,
  type StudentPublic,
  StudentsService,
} from "@/client"
import { DataTable } from "@/components/Common/DataTable"
import { ErrorState, LoadingState } from "@/components/Common/FeedbackState"
import {
  FilterSearch,
  FilterSelect,
  ResetFiltersButton,
} from "@/components/Common/FilterControls"
import { RowActions } from "@/components/Common/RowActions"
import { SummaryCard } from "@/components/Common/SummaryCard"
import { badgeTone, statusTone } from "@/components/Common/statusStyles"
import { useSectionStudentTools } from "@/components/Sections/SectionStudentTools"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { STUDENT_SEARCH_PAGE_SIZE } from "@/lib/studentPagination"

const PAGE_SIZE = STUDENT_SEARCH_PAGE_SIZE

const STATUS_OPTIONS = [
  { value: "all", label: "All statuses" },
  { value: "regular", label: "Regular" },
  { value: "irregular", label: "Irregular" },
] as const

const statusText = (student: StudentPublic) =>
  student.academic_status ? String(student.academic_status) : "—"

function useSectionCount(
  sectionId: string,
  academicStatus?: "regular" | "irregular",
) {
  return useQuery({
    queryKey: ["students", "section", sectionId, "overview", academicStatus],
    queryFn: async () =>
      (
        await StudentsService.readStudents({
          query: {
            section_id: sectionId,
            academic_status: academicStatus,
            skip: 0,
            limit: 1,
          },
        })
      ).data.count,
  })
}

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
  const registryQuery = useQuery({
    queryKey: ["academicRegistrySections", "section-students", sectionId],
    queryFn: () =>
      AcademicRegistryService.registryReadSections({
        query: { academic_year_id: sectionQuery.data?.data.academic_year_id },
      }),
    enabled: Boolean(sectionQuery.data),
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

  // Whole-section figures for the Overview; they ignore the table filters.
  const totalCount = useSectionCount(sectionId)
  const regularCount = useSectionCount(sectionId, "regular")
  const irregularCount = useSectionCount(sectionId, "irregular")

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
  // The full section name, as the Classes Students tab shows it
  // ("BSIT WMAD 3A", "BSIT 2A"): the registry row carries the major.
  const registryRow = registryQuery.data?.data.data.find(
    (row) => row.id === sectionId,
  )
  const sectionCode =
    registryRow?.section_code?.trim() ||
    section?.section_code?.trim() ||
    section?.section_name.trim() ||
    ""
  const labelPrefix = [
    registryRow?.program_code?.trim() || program?.program_code,
    registryRow?.major_code?.trim(),
  ]
    .filter(Boolean)
    .join(" ")
  const sectionLabel =
    labelPrefix &&
    !sectionCode.toLocaleUpperCase().startsWith(labelPrefix.toLocaleUpperCase())
      ? `${labelPrefix} ${sectionCode}`
      : sectionCode
  const columns: ColumnDef<StudentPublic>[] = [
    {
      id: "student",
      header: "Student",
      cell: ({ row }) => (
        <div>
          <div className="font-medium">
            <Link
              className="underline-offset-4 hover:underline"
              to="/sections/$sectionId/students/$studentId"
              params={{ sectionId, studentId: row.original.id }}
              search={{ from: "section" }}
            >
              {row.original.person_name ?? "Unknown"}
            </Link>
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
      cell: () => section?.year_level || "—",
    },
    {
      id: "section",
      header: "Section",
      cell: () => (
        <Link
          className="underline underline-offset-4"
          to="/sections/$sectionId"
          params={{ sectionId }}
        >
          {sectionLabel}
        </Link>
      ),
    },
    {
      id: "status",
      header: "Status",
      cell: ({ row }) =>
        row.original.academic_status ? (
          <Badge
            variant="outline"
            className={statusTone(statusText(row.original))}
          >
            {statusText(row.original).charAt(0).toUpperCase() +
              statusText(row.original).slice(1)}
          </Badge>
        ) : (
          "—"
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

  const backLink = (
    <div>
      <Button variant="ghost" size="sm" className="-ml-2" asChild>
        <Link to="/sections/$sectionId" params={{ sectionId }}>
          <ArrowLeft />
          Section Details
        </Link>
      </Button>
    </div>
  )

  if (sectionQuery.isLoading) {
    return (
      <div className="flex flex-col gap-6">
        {backLink}
        <div className="rounded-xl border bg-card p-6 shadow-sm">
          <Skeleton className="h-8 w-48 max-w-full" aria-hidden="true" />
          <p className="mt-4 text-sm text-muted-foreground">Loading section…</p>
        </div>
      </div>
    )
  }

  if (sectionQuery.isError || !section) {
    const sectionNotFound =
      sectionQuery.error instanceof Error &&
      /404|not found/i.test(sectionQuery.error.message)
    return (
      <div className="flex flex-col gap-6">
        <div>
          <Button variant="ghost" size="sm" className="-ml-2" asChild>
            <Link to="/sections">
              <ArrowLeft />
              Classes
            </Link>
          </Button>
        </div>
        <div className="flex flex-col items-center gap-2 rounded-xl border bg-card p-8 text-center shadow-sm">
          <div className="rounded-full bg-destructive/10 p-3">
            <AlertCircle
              className="size-6 text-destructive"
              aria-hidden="true"
            />
          </div>
          <p className="mt-1 text-base font-medium">
            {sectionNotFound
              ? "Section not found."
              : "Unable to load section details."}
          </p>
          <p className="text-sm text-muted-foreground">
            {sectionNotFound
              ? "The requested academic section could not be found."
              : "Check your connection and try again."}
          </p>
          <div className="mt-3 flex flex-wrap justify-center gap-2">
            {!sectionNotFound && (
              <Button
                className="min-h-11"
                onClick={() => void sectionQuery.refetch()}
              >
                Retry loading section
              </Button>
            )}
            <Button variant="outline" className="min-h-11" asChild>
              <Link to="/sections">
                <ArrowLeft />
                Back to sections
              </Link>
            </Button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        {backLink}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 flex-col gap-2">
            <div className="flex min-w-0 flex-wrap items-center gap-3">
              <h1 className="break-words text-2xl font-bold tracking-tight sm:text-3xl">
                {sectionLabel}
              </h1>
              <Badge variant="outline" className={badgeTone.blue}>
                {section.year_level}
              </Badge>
              <Badge variant="outline">{section.academic_year}</Badge>
            </div>
            <p className="text-sm text-muted-foreground">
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
              )}
            </p>
          </div>
          <Button
            variant="cta"
            size="cta"
            className="sm:shrink-0"
            onClick={() => tools.setAddStudentOpen(true)}
          >
            <Plus />
            Add Student
          </Button>
        </div>
      </div>

      <section
        aria-label="Overview"
        className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3"
      >
        <div className="col-span-2 lg:col-span-1">
          <SummaryCard
            title="Students"
            value={totalCount.data}
            loading={totalCount.isLoading}
            description="Students enrolled in this section"
            icon={UsersRound}
          />
        </div>
        <SummaryCard
          title="Regular"
          value={regularCount.data}
          loading={regularCount.isLoading}
          description="Students with a regular load"
          icon={CircleCheck}
        />
        <SummaryCard
          title="Irregular"
          value={irregularCount.data}
          loading={irregularCount.isLoading}
          description="Students with an irregular load"
          icon={TriangleAlert}
        />
      </section>

      <DataTable
        columns={columns}
        data={students}
        filters={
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
        }
        state={
          studentsQuery.isLoading ? (
            <LoadingState title="Loading students…" lines={5} />
          ) : studentsQuery.isError ? (
            <ErrorState
              title="Unable to load students."
              onRetry={() => void studentsQuery.refetch()}
            />
          ) : undefined
        }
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
          csvName: `${sectionLabel}-students`,
          csvRows: (rows) => [
            [
              "Student number",
              "Name",
              "Email",
              "Year level",
              "Section",
              "Status",
            ],
            ...rows.map((row) => [
              row.student_number,
              row.person_name ?? "Unknown",
              row.email ?? "",
              section.year_level,
              sectionLabel,
              statusText(row),
            ]),
          ],
        }}
      />
      {tools.dialogs}
    </div>
  )
}
