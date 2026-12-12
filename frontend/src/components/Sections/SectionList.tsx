import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import type { ColumnDef } from "@tanstack/react-table"
import {
  Download,
  Eye,
  FileSpreadsheet,
  FileText,
  FileUp,
  Pencil,
  Plus,
  Printer,
  UserPlus,
} from "lucide-react"
import { type ReactNode, useEffect, useState } from "react"
import { toast } from "sonner"
import {
  AcademicCatalogService,
  AcademicProgramsService,
  AcademicRegistryService,
  AcademicSectionsService,
  StudentsService,
} from "@/client"
import { DataTable } from "@/components/Common/DataTable"
import {
  FilterSearch,
  FilterSelect,
  ResetFiltersButton,
} from "@/components/Common/FilterControls"
import {
  ModalSection,
  modalBody,
  modalFooter,
  modalHeader,
  modalShell,
} from "@/components/Common/ModalLayout"
import { RowActions } from "@/components/Common/RowActions"
import {
  downloadBlob,
  useSectionStudentTools,
} from "@/components/Sections/SectionStudentTools"
import { StudentImportDialog } from "@/components/Sections/StudentImportDialog"
import { StudentsOverview } from "@/components/Sections/StudentsOverview"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { useAcademicYear } from "@/context/AcademicYearContext"
import { errorMessage } from "@/lib/errorMessage"

type SectionFilters = {
  program: string
  major: string
  yearLevel: string
}

const noSectionFilters: SectionFilters = {
  program: "all",
  major: "all",
  yearLevel: "all",
}

// Sections that have no major are picked with this value.
const NO_MAJOR = "none"

function sectionMatches(
  section: any,
  f: SectionFilters,
  search: string,
  studentSectionIds: Set<string>,
) {
  if (f.program !== "all" && section.program_code !== f.program) return false
  if (f.yearLevel !== "all" && section.year_level !== f.yearLevel) return false
  if (f.major === NO_MAJOR && section.major_code) return false
  if (
    f.major !== "all" &&
    f.major !== NO_MAJOR &&
    section.major_code !== f.major
  )
    return false
  const words = search.toLowerCase().split(/\s+/).filter(Boolean)
  if (words.length === 0) return true
  // A section also matches when a student found by the search is in it.
  if (studentSectionIds.has(section.id)) return true
  const text = [
    section.program_code,
    section.program_name,
    section.major_code,
    section.major_name,
    section.section_code,
    section.section_name,
    section.year_level,
    section.class_representative,
  ]
    .join(" ")
    .toLowerCase()
  return words.every((word) => text.includes(word))
}

function sectionFilterOptions(sections: any[]) {
  const collator = new Intl.Collator(undefined, { numeric: true })
  const distinct = (values: (string | null | undefined)[]) =>
    [...new Set(values.filter((v): v is string => Boolean(v)))].sort(
      collator.compare,
    )
  const pick = (all: string, values: string[]) => [
    { value: "all", label: all },
    ...values.map((value) => ({ value, label: value })),
  ]
  return {
    programs: pick(
      "All courses",
      distinct(sections.map((section) => section.program_code)),
    ),
    majors: [
      ...pick(
        "All majors",
        distinct(sections.map((section) => section.major_code)),
      ),
      ...(sections.some((section) => !section.major_code)
        ? [{ value: NO_MAJOR, label: "No major" }]
        : []),
    ],
    yearLevels: pick(
      "All year levels",
      distinct(sections.map((section) => section.year_level)),
    ),
  }
}

// A labelled field of the section dialog, with a red * (all its fields are required).
function SectionField({
  id,
  label,
  hint,
  className,
  children,
}: {
  id: string
  label: string
  hint?: string
  className?: string
  children: ReactNode
}) {
  return (
    <div className={`grid content-start gap-2 ${className ?? ""}`}>
      <label htmlFor={id} className="text-sm font-medium">
        {label}
        <span className="text-destructive" aria-hidden="true">
          {" "}
          *
        </span>
      </label>
      {children}
      {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  )
}

function escapeHtml(value: unknown) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
}

function SectionList({
  search,
  debouncedSearch,
  onSearchChange,
  tabs,
  showAddStudent,
  children,
}: {
  search: string
  debouncedSearch: string
  onSearchChange: (value: string) => void
  /** The Sections / Students tab row, shown under the Overview cards. */
  tabs: ReactNode
  /** The Students tab is showing: offer Add Student in the header. */
  showAddStudent: boolean
  /** Shown in place of the sections table (the Students tab). */
  children?: ReactNode
}) {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const [sectionDialog, setSectionDialog] = useState(false)
  const [editingSection, setEditingSection] = useState<any>(null)
  const [addTarget, setAddTarget] = useState<any>(null)
  const [downloadTarget, setDownloadTarget] = useState<any>(null)
  const [printTarget, setPrintTarget] = useState<any>(null)
  const [importDialog, setImportDialog] = useState(false)
  const [programId, setProgramId] = useState("")
  const [academicYearId, setAcademicYearId] = useState("")
  const [yearLevel, setYearLevel] = useState("1st Year")
  const [sectionCode, setSectionCode] = useState("")
  const [majorId, setMajorId] = useState("")
  const [sectionFilters, setSectionFilters] =
    useState<SectionFilters>(noSectionFilters)
  const [addStudentSectionOpen, setAddStudentSectionOpen] = useState(false)
  const [addStudentSectionId, setAddStudentSectionId] = useState("")
  const tools = useSectionStudentTools(addTarget, () => setAddTarget(null))
  const { activeAcademicYear } = useAcademicYear()

  const programsQuery = useQuery({
    queryKey: ["academicPrograms", "section-registry"],
    queryFn: () =>
      AcademicProgramsService.programsReadAcademicPrograms({
        query: { skip: 0, limit: 100 },
      }),
  })
  const yearsQuery = useQuery({
    queryKey: ["academicYears", "section-registry"],
    queryFn: async () =>
      (await AcademicRegistryService.registryReadAcademicYears()).data,
  })
  const sectionsQuery = useQuery({
    queryKey: ["academicRegistrySections", activeAcademicYear?.id],
    queryFn: async () =>
      (
        await AcademicRegistryService.registryReadSections({
          query: { academic_year_id: activeAcademicYear?.id },
        })
      ).data,
    enabled: Boolean(activeAcademicYear),
  })
  const majorsQuery = useQuery({
    queryKey: ["academicMajors", programId],
    queryFn: async () =>
      (
        await AcademicCatalogService.catalogReadMajors({
          query: { program_id: programId },
        })
      ).data,
    enabled: Boolean(programId),
  })
  const printRosterQuery = useQuery({
    queryKey: ["academicRegistryPrintRoster", printTarget?.id],
    queryFn: async () =>
      (
        await AcademicRegistryService.registryReadSectionStudents({
          path: { section_id: printTarget.id },
        })
      ).data,
    enabled: Boolean(printTarget),
  })
  // Sections of the students the search finds (first 100 matches).
  const studentMatchesQuery = useQuery({
    queryKey: ["students", "section-matches", debouncedSearch],
    queryFn: () =>
      StudentsService.readStudents({
        query: { search: debouncedSearch, limit: 100 },
      }),
    enabled: debouncedSearch.length > 0,
  })
  const programs = programsQuery.data?.data.data ?? []
  const years = yearsQuery.data?.data ?? []
  const sections = sectionsQuery.data?.data ?? []
  const studentSectionIds = new Set(
    (studentMatchesQuery.data?.data.data ?? [])
      .map((student) => student.section_id)
      .filter((id): id is string => Boolean(id)),
  )
  const filteredSections = sections.filter((section: any) =>
    sectionMatches(section, sectionFilters, debouncedSearch, studentSectionIds),
  )
  const sectionOptions = sectionFilterOptions(sections)
  const hasSectionFilters =
    search.trim() !== "" ||
    JSON.stringify(sectionFilters) !== JSON.stringify(noSectionFilters)
  const resetSectionFilters = () => {
    setSectionFilters(noSectionFilters)
    onSearchChange("")
  }

  const selectedProgram = programs.find(
    (program: any) => program.id === programId,
  )
  const majorOptions = majorsQuery.data?.data ?? []
  const currentYear = years.find((year: any) => year.is_current) ?? years[0]

  const resetSectionForm = () => {
    setEditingSection(null)
    setProgramId(programs[0]?.id ?? "")
    setAcademicYearId(currentYear?.id ?? "")
    setYearLevel("1st Year")
    setSectionCode("")
    setMajorId("")
  }

  const openCreate = () => {
    resetSectionForm()
    setSectionDialog(true)
  }

  const openEdit = (section: any) => {
    setEditingSection(section)
    setProgramId(section.program_id)
    setAcademicYearId(section.academic_year_id)
    setYearLevel(section.year_level)
    setSectionCode(section.section_code)
    setMajorId(
      majorOptions.find((major: any) => major.code === section.major_code)
        ?.id ?? "",
    )
    setSectionDialog(true)
  }

  const saveSection = useMutation({
    meta: { skipGlobalInvalidation: true },
    mutationFn: async () => {
      const upperYear = yearLevel === "3rd Year" || yearLevel === "4th Year"
      const payload = {
        program_id: programId,
        academic_year_id: academicYearId,
        year_level: yearLevel,
        section_code: sectionCode.trim().toUpperCase(),
        major_id: upperYear ? majorId || null : null,
      }
      if (
        !payload.program_id ||
        !payload.academic_year_id ||
        !payload.section_code
      )
        throw new Error("Course, academic year, and section are required")
      if (upperYear && !payload.major_id)
        throw new Error("Major is required for third- and fourth-year sections")
      return editingSection
        ? AcademicRegistryService.registryUpdateSection({
            path: { section_id: editingSection.id },
            body: payload,
          })
        : AcademicRegistryService.registryCreateSection({ body: payload })
    },
    onSuccess: () => {
      toast.success(editingSection ? "Section updated" : "Section created")
      setSectionDialog(false)
      void queryClient.invalidateQueries({
        queryKey: ["academicRegistrySections"],
      })
    },
    onError: (error) =>
      toast.error(errorMessage(error, "Unable to save section")),
  })

  const exportFile = async (section: any, format: "xlsx" | "docx") => {
    try {
      const options = {
        path: { section_id: section.id },
        responseType: "blob",
      } as const
      const response =
        format === "xlsx"
          ? await AcademicSectionsService.sectionsExportAcademicSectionXlsx(
              options,
            )
          : await AcademicSectionsService.sectionsExportAcademicSectionDocx(
              options,
            )
      const disposition = response.headers["content-disposition"] as
        | string
        | undefined
      const filename =
        disposition?.match(/filename="?([^";]+)"?/)?.[1] ??
        `${section.program_code}-${section.section_code}-${section.academic_year}.${format}`
      downloadBlob(response.data as Blob, filename)
      setDownloadTarget(null)
    } catch {
      toast.error(`Unable to generate the ${format.toUpperCase()} file`)
    }
  }

  const exportCsv = async (section: any) => {
    try {
      const { data: roster }: { data: any } =
        await AcademicRegistryService.registryReadSectionStudents({
          path: { section_id: section.id },
        })
      const rows: Array<Array<string | number>> = roster.data.map(
        (student: any, index: number) => [
          index + 1,
          student.student_number,
          student.last_name,
          student.first_name,
          student.middle_name ?? "",
          student.extension ?? "",
          student.email ?? "",
          student.contact_number ?? "",
          student.student_status,
        ],
      )
      const csv = [
        [
          "#",
          "Student Number",
          "Last Name",
          "First Name",
          "Middle Name",
          "Extension",
          "Email",
          "Contact Number",
          "Status",
        ],
        ...rows,
      ]
        .map((row) =>
          row
            .map(
              (value: string | number) =>
                `"${String(value).replaceAll('"', '""')}"`,
            )
            .join(","),
        )
        .join("\r\n")
      downloadBlob(
        new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }),
        `${section.program_code}-${section.section_code}-${section.academic_year}.csv`,
      )
      setDownloadTarget(null)
    } catch {
      toast.error("Unable to generate the CSV file")
    }
  }

  const printPreview = printRosterQuery.data?.data ?? []

  const printRoster = () => {
    if (!printTarget) return
    const rows = printPreview
      .map(
        (student: any, index: number) =>
          `<tr><td>${index + 1}</td><td>${escapeHtml(student.student_number)}</td><td>${escapeHtml(student.last_name)}</td><td>${escapeHtml(student.first_name)}</td><td>${escapeHtml(student.middle_name)}</td></tr>`,
      )
      .join("")
    const popup = window.open("", "_blank", "width=1000,height=800")
    if (!popup) {
      toast.error("Allow pop-ups to print the roster")
      return
    }
    popup.document.write(
      `<!doctype html><html><head><title>${escapeHtml(printTarget.program_code)} ${escapeHtml(printTarget.section_code)}</title><style>body{font-family:Arial,sans-serif;padding:32px;color:#111}header{text-align:center;margin-bottom:24px}h1{margin:0 0 6px;font-size:20px}p{margin:3px 0;color:#555}table{width:100%;border-collapse:collapse}th,td{border:1px solid #aaa;padding:7px;text-align:left}th{background:#eee}@media print{body{padding:0}}</style></head><body><header><h1>Laguna State Polytechnic University</h1><p>College of Computer Studies</p><p>${escapeHtml(printTarget.program_code)}${printTarget.major_code ? ` · ${escapeHtml(printTarget.major_code)}` : ""} ${escapeHtml(printTarget.section_code)}</p><p>${escapeHtml(printTarget.year_level)} · Academic Year ${escapeHtml(printTarget.academic_year)}</p></header><table><thead><tr><th>#</th><th>Student Number</th><th>Last Name</th><th>First Name</th><th>Middle Name</th></tr></thead><tbody>${rows}</tbody></table><script>window.onload=()=>window.print()</script></body></html>`,
    )
    popup.document.close()
  }

  const canChooseMajor = Boolean(
    selectedProgram && (yearLevel === "3rd Year" || yearLevel === "4th Year"),
  )

  // Fill the Major once the course's majors load: the edited section's own
  // major, or the only major a course has (BSCS: IS, Intelligent Systems).
  useEffect(() => {
    if (!canChooseMajor || majorId) return
    const match =
      majorOptions.find(
        (major: any) => major.code === editingSection?.major_code,
      ) ?? (majorOptions.length === 1 ? majorOptions[0] : undefined)
    if (match) setMajorId(match.id)
  }, [canChooseMajor, majorId, majorOptions, editingSection])

  const sectionColumns: ColumnDef<any>[] = [
    {
      // Course, major and section in one column: "BSIT NET 3A" over the
      // course (and major) name.
      id: "section",
      header: "Section",
      accessorFn: (row) =>
        [row.program_code, row.major_code, row.section_code]
          .filter(Boolean)
          .join(" "),
      cell: ({ row }) => (
        <div className="min-w-0">
          <p className="font-semibold">
            {row.original.program_code}
            {row.original.major_code ? ` ${row.original.major_code}` : ""}{" "}
            {row.original.section_code}
          </p>
          <p className="max-w-80 truncate text-xs text-muted-foreground">
            {row.original.major_name ?? row.original.program_name}
          </p>
        </div>
      ),
    },
    { accessorKey: "year_level", header: "Year Level" },
    {
      accessorKey: "enrolled",
      header: "Enrolled",
      cell: ({ row }) => (
        <span>
          <span className="font-semibold">{row.original.enrolled}</span>{" "}
          <span className="text-muted-foreground">
            {row.original.enrolled === 1 ? "student" : "students"}
          </span>
        </span>
      ),
    },
    {
      id: "class_representative",
      header: "Representative",
      accessorFn: (row) => row.class_representative ?? "",
      cell: ({ row }) =>
        row.original.class_representative ? (
          <span className="font-medium">
            {row.original.class_representative}
          </span>
        ) : (
          <span
            className="text-muted-foreground"
            title="No class representative assigned"
          >
            <span aria-hidden="true">—</span>
            <span className="sr-only">Not assigned</span>
          </span>
        ),
    },
    {
      id: "actions",
      header: "Actions",
      cell: ({ row }) => (
        <RowActions
          name={`${row.original.program_code} ${row.original.section_code}`}
          actions={[
            {
              label: "View",
              title: "View",
              variant: "tintTeal",
              icon: <Eye aria-hidden="true" />,
              onSelect: () =>
                navigate({
                  to: "/sections/$sectionId/students",
                  params: { sectionId: row.original.id },
                }),
            },
            {
              label: "Edit",
              title: "Edit section",
              variant: "tintBlue",
              icon: <Pencil aria-hidden="true" />,
              onSelect: () => openEdit(row.original),
            },
            {
              label: "Add student",
              title: "Add student",
              variant: "tintGreen",
              icon: <UserPlus aria-hidden="true" />,
              onSelect: () => {
                setAddTarget(row.original)
                tools.setAddStudentOpen(true)
              },
            },
          ]}
          items={[
            {
              label: "Print preview",
              title: "Print preview",
              icon: <Printer aria-hidden="true" />,
              onSelect: () => setPrintTarget(row.original),
            },
            {
              label: "Download",
              title: "Download",
              icon: <Download aria-hidden="true" />,
              onSelect: () => setDownloadTarget(row.original),
            },
          ]}
        />
      ),
    },
  ]

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
          Classes
        </h1>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Button
            variant="outline"
            size="cta"
            onClick={() => setImportDialog(true)}
          >
            <FileUp />
            Import students
          </Button>
          {/* The primary (ringed) button follows the tab being looked at. */}
          {showAddStudent ? (
            <Button variant="outline" size="cta" onClick={openCreate}>
              <Plus />
              Add section
            </Button>
          ) : null}
          {showAddStudent ? (
            <Button
              variant="cta"
              size="cta"
              onClick={() => {
                setAddStudentSectionId(sections[0]?.id ?? "")
                setAddStudentSectionOpen(true)
              }}
              disabled={sections.length === 0}
            >
              <Plus />
              Add Student
            </Button>
          ) : (
            <Button variant="cta" size="cta" onClick={openCreate}>
              <Plus />
              Add section
            </Button>
          )}
        </div>
      </header>
      <StudentsOverview
        sections={sectionsQuery.data?.data}
        loading={sectionsQuery.isLoading}
      />
      <div>
        {tabs}
        {children ? (
          children
        ) : sectionsQuery.isLoading || sectionsQuery.isError ? (
          <DataTable
            columns={sectionColumns}
            data={[]}
            state={
              sectionsQuery.isLoading ? (
                <p className="py-12 text-center text-sm text-muted-foreground">
                  Loading sections…
                </p>
              ) : (
                <div className="flex flex-col items-center gap-3 py-12 text-center">
                  <p>Unable to load sections.</p>
                  <p className="text-sm text-muted-foreground">
                    {sectionsQuery.error instanceof Error
                      ? sectionsQuery.error.message
                      : "Check your connection and try again."}
                  </p>
                  <Button
                    variant="outline"
                    onClick={() => void sectionsQuery.refetch()}
                    disabled={sectionsQuery.isFetching}
                  >
                    {sectionsQuery.isFetching ? "Retrying…" : "Retry"}
                  </Button>
                </div>
              )
            }
          />
        ) : (
          <DataTable
            columns={sectionColumns}
            data={filteredSections}
            allRows
            filters={
              <div className="grid min-w-0 gap-3 sm:grid-cols-2 xl:grid-cols-[2fr_repeat(3,minmax(0,1fr))]">
                <FilterSearch
                  className="sm:col-span-2 xl:col-span-1"
                  ariaLabel="Search students"
                  value={search}
                  onChange={onSearchChange}
                  placeholder="Section or student name"
                />
                <FilterSelect
                  id="sections-program-filter"
                  label="Course"
                  value={sectionFilters.program}
                  onChange={(program) =>
                    setSectionFilters({ ...sectionFilters, program })
                  }
                  options={sectionOptions.programs}
                />
                <FilterSelect
                  id="sections-major-filter"
                  label="Major"
                  value={sectionFilters.major}
                  onChange={(major) =>
                    setSectionFilters({ ...sectionFilters, major })
                  }
                  options={sectionOptions.majors}
                />
                <FilterSelect
                  id="sections-year-level-filter"
                  label="Year level"
                  value={sectionFilters.yearLevel}
                  onChange={(yearLevel) =>
                    setSectionFilters({ ...sectionFilters, yearLevel })
                  }
                  options={sectionOptions.yearLevels}
                />
              </div>
            }
            emptyTitle={
              hasSectionFilters ? "No sections match." : "No sections found"
            }
            emptyDescription={
              hasSectionFilters
                ? "Try other words, or clear the filters."
                : "Add a section to see it here."
            }
            emptyAction={
              hasSectionFilters ? (
                <ResetFiltersButton onClick={resetSectionFilters} />
              ) : undefined
            }
            selection={{
              getRowId: (row: any) => row.id,
              getRowLabel: (row: any) =>
                `${row.program_code} ${row.section_code}`,
              csvName: "sections",
              csvRows: (rows: any[]) => [
                [
                  "Course",
                  "Major",
                  "Section",
                  "Year level",
                  "Enrolled",
                  "Representative",
                ],
                ...rows.map((row) => [
                  row.program_code,
                  row.major_code ?? "",
                  row.section_code,
                  row.year_level,
                  row.enrolled,
                  row.class_representative ?? "",
                ]),
              ],
            }}
          />
        )}
      </div>

      <StudentImportDialog
        open={importDialog}
        onOpenChange={setImportDialog}
        academicYear={activeAcademicYear}
        sections={sections}
        onImported={async () => {
          await Promise.all([
            queryClient.invalidateQueries({
              queryKey: ["academicRegistryRoster"],
            }),
            queryClient.invalidateQueries({
              queryKey: ["academicRegistrySections"],
            }),
          ])
        }}
      />

      <Dialog open={sectionDialog} onOpenChange={setSectionDialog}>
        <DialogContent className={`${modalShell} sm:max-w-2xl sm:p-0`}>
          <DialogHeader className={modalHeader}>
            <DialogTitle className="text-xl">
              {editingSection ? "Edit Section" : "Add Section"}
            </DialogTitle>
            <DialogDescription>
              {editingSection
                ? "Update the section's course, year level or academic year. Fields marked * are required."
                : "Create a section for an academic year. Fields marked * are required."}
            </DialogDescription>
          </DialogHeader>
          <form
            className="flex min-h-0 flex-1 flex-col"
            onSubmit={(event) => {
              event.preventDefault()
              saveSection.mutate()
            }}
            noValidate
          >
            <div className={`${modalBody} flex flex-col gap-6`}>
              <ModalSection title="Section details" className="sm:grid-cols-3">
                <SectionField
                  id="section-program"
                  label="Course"
                  className="sm:col-span-3"
                >
                  <Select
                    value={programId}
                    onValueChange={(value) => {
                      setProgramId(value)
                      setMajorId("")
                    }}
                  >
                    <SelectTrigger
                      id="section-program"
                      className="w-full data-[size=default]:h-11"
                    >
                      <SelectValue placeholder="Select course" />
                    </SelectTrigger>
                    <SelectContent>
                      {programs.map((program: any) => (
                        <SelectItem key={program.id} value={program.id}>
                          {program.program_code} · {program.program_name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </SectionField>
                <SectionField id="section-year-level" label="Year Level">
                  <Select
                    value={yearLevel}
                    onValueChange={(value) => {
                      setYearLevel(value)
                      if (value === "1st Year" || value === "2nd Year")
                        setMajorId("")
                    }}
                  >
                    <SelectTrigger
                      id="section-year-level"
                      className="w-full data-[size=default]:h-11"
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {["1st Year", "2nd Year", "3rd Year", "4th Year"].map(
                        (year) => (
                          <SelectItem key={year} value={year}>
                            {year}
                          </SelectItem>
                        ),
                      )}
                    </SelectContent>
                  </Select>
                </SectionField>
                <SectionField id="section-code" label="Section">
                  <Input
                    id="section-code"
                    value={sectionCode}
                    onChange={(event) =>
                      setSectionCode(event.target.value.toUpperCase())
                    }
                    placeholder="3A"
                    maxLength={20}
                    className="h-11"
                  />
                </SectionField>
                <SectionField id="section-year" label="Academic Year">
                  <Select
                    value={academicYearId}
                    onValueChange={setAcademicYearId}
                  >
                    <SelectTrigger
                      id="section-year"
                      className="w-full data-[size=default]:h-11"
                    >
                      <SelectValue placeholder="Select academic year" />
                    </SelectTrigger>
                    <SelectContent>
                      {years.map((year: any) => (
                        <SelectItem key={year.id} value={year.id}>
                          {year.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </SectionField>
                {canChooseMajor && (
                  <SectionField
                    id="section-major"
                    label="Major"
                    hint="Required for third- and fourth-year sections."
                    className="sm:col-span-3"
                  >
                    <Select value={majorId} onValueChange={setMajorId}>
                      <SelectTrigger
                        id="section-major"
                        className="w-full data-[size=default]:h-11"
                      >
                        <SelectValue placeholder="Select major" />
                      </SelectTrigger>
                      <SelectContent>
                        {majorOptions.map((major: any) => (
                          <SelectItem key={major.id} value={major.id}>
                            {major.code} · {major.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </SectionField>
                )}
              </ModalSection>
            </div>
            <DialogFooter className={modalFooter}>
              <Button
                type="button"
                variant="outline"
                className="min-h-11"
                onClick={() => setSectionDialog(false)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                className="min-h-11"
                disabled={saveSection.isPending}
              >
                {saveSection.isPending ? "Saving…" : "Save section"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {tools.dialogs}

      <Dialog
        open={addStudentSectionOpen}
        onOpenChange={setAddStudentSectionOpen}
      >
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Add Student</DialogTitle>
            <DialogDescription>
              Choose the section for this student.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <span className="text-sm font-medium">Section</span>
            <Select
              value={addStudentSectionId}
              onValueChange={setAddStudentSectionId}
            >
              <SelectTrigger>
                <SelectValue placeholder="Select a section" />
              </SelectTrigger>
              <SelectContent>
                {sections.map((section: any) => (
                  <SelectItem key={section.id} value={section.id}>
                    {section.program_code}
                    {section.major_code ? ` ${section.major_code}` : ""}{" "}
                    {section.section_code}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setAddStudentSectionOpen(false)}
            >
              Cancel
            </Button>
            <Button
              disabled={
                !sections.some(
                  (section: any) => section.id === addStudentSectionId,
                )
              }
              onClick={() => {
                const section = sections.find(
                  (item: any) => item.id === addStudentSectionId,
                )
                if (!section) return
                setAddTarget(section)
                setAddStudentSectionOpen(false)
                tools.setAddStudentOpen(true)
              }}
            >
              Continue
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(downloadTarget)}
        onOpenChange={(open) => !open && setDownloadTarget(null)}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Download roster</DialogTitle>
            <DialogDescription>
              Choose a format for {downloadTarget?.program_code}{" "}
              {downloadTarget?.section_code}.
            </DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-3 gap-3">
            <Button
              variant="outline"
              className="h-24 flex-col gap-2"
              onClick={() => void exportFile(downloadTarget, "xlsx")}
            >
              <FileSpreadsheet className="size-6" />
              <span>XLSX</span>
            </Button>
            <Button
              variant="outline"
              className="h-24 flex-col gap-2"
              onClick={() => void exportFile(downloadTarget, "docx")}
            >
              <FileText className="size-6" />
              <span>DOCX</span>
            </Button>
            <Button
              variant="outline"
              className="h-24 flex-col gap-2"
              onClick={() => void exportCsv(downloadTarget)}
            >
              <span className="text-lg font-bold">CSV</span>
              <span>CSV</span>
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(printTarget)}
        onOpenChange={(open) => !open && setPrintTarget(null)}
      >
        <DialogContent className="!w-[calc(100vw-48px)] !max-w-[1440px] !h-[calc(100vh-64px)] !max-h-[900px] overflow-hidden p-0 gap-0">
          <div className="flex h-full min-h-0 flex-col">
            <DialogHeader className="shrink-0 border-b px-7 py-5 pr-16">
              <DialogTitle>Print Preview</DialogTitle>
              <DialogDescription>
                Formatted roster preview for {printTarget?.program_code}{" "}
                {printTarget?.major_code ? `· ${printTarget.major_code}` : ""}{" "}
                {printTarget?.section_code}.
              </DialogDescription>
            </DialogHeader>
            <div className="min-h-0 flex-1 overflow-auto bg-white px-7 py-6 text-black">
              <div className="mb-6 text-center">
                <h2 className="text-lg font-bold">
                  Laguna State Polytechnic University
                </h2>
                <p>College of Computer Studies</p>
                <p className="font-semibold">
                  {printTarget?.program_code}
                  {printTarget?.major_code
                    ? ` · ${printTarget.major_code}`
                    : ""}{" "}
                  {printTarget?.section_code}
                </p>
                <p>
                  {printTarget?.year_level} · Academic Year{" "}
                  {printTarget?.academic_year}
                </p>
              </div>
              {printRosterQuery.isLoading ? (
                <p className="py-8 text-center">Loading preview…</p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>#</TableHead>
                      <TableHead>Student Number</TableHead>
                      <TableHead>Last Name</TableHead>
                      <TableHead>First Name</TableHead>
                      <TableHead>Middle Name</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {printPreview.map((student: any, index: number) => (
                      <TableRow key={student.id}>
                        <TableCell>{index + 1}</TableCell>
                        <TableCell>{student.student_number}</TableCell>
                        <TableCell>{student.last_name}</TableCell>
                        <TableCell>{student.first_name}</TableCell>
                        <TableCell>{student.middle_name ?? ""}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </div>
            <DialogFooter className="shrink-0 border-t px-7 py-3">
              <Button variant="outline" onClick={() => setPrintTarget(null)}>
                Close
              </Button>
              <Button
                onClick={printRoster}
                disabled={printRosterQuery.isLoading || !printPreview.length}
              >
                <Printer />
                Print
              </Button>
            </DialogFooter>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}

export default SectionList
