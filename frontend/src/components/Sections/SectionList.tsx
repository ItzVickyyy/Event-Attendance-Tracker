import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import type { ColumnDef } from "@tanstack/react-table"
import {
  Download,
  FileSpreadsheet,
  FileText,
  FileUp,
  Pencil,
  Plus,
  Printer,
  QrCode,
  Trash2,
  UsersRound,
} from "lucide-react"
import { type ReactNode, useMemo, useRef, useState } from "react"
import { toast } from "sonner"
import {
  AcademicCatalogService,
  AcademicProgramsService,
  AcademicRegistryService,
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
import { StudentQrCode, saveQrPng } from "@/components/Common/StudentQrCode"
import { statusTone } from "@/components/Common/statusStyles"
import { StudentImportDialog } from "@/components/Sections/StudentImportDialog"
import { StudentCredentialsDialog } from "@/components/Students/StudentCredentialsDialog"
import { Badge } from "@/components/ui/badge"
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
import { sectionStudentMutationQueryKeys } from "@/lib/academicRegistryQueryKeys"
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

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement("a")
  anchor.href = url
  anchor.download = filename
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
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
}: {
  search: string
  debouncedSearch: string
  onSearchChange: (value: string) => void
  /** The Sections / Students tab band, shown at the top of the card. */
  tabs: ReactNode
}) {
  const queryClient = useQueryClient()
  const [sectionDialog, setSectionDialog] = useState(false)
  const [editingSection, setEditingSection] = useState<any>(null)
  const [studentsTarget, setStudentsTarget] = useState<any>(null)
  const [downloadTarget, setDownloadTarget] = useState<any>(null)
  const [printTarget, setPrintTarget] = useState<any>(null)
  const [studentTarget, setStudentTarget] = useState<any>(null)
  const [deleteTarget, setDeleteTarget] = useState<any>(null)
  const [qrTarget, setQrTarget] = useState<any>(null)
  const [importDialog, setImportDialog] = useState(false)
  const [programId, setProgramId] = useState("")
  const [academicYearId, setAcademicYearId] = useState("")
  const [yearLevel, setYearLevel] = useState("1st Year")
  const [sectionCode, setSectionCode] = useState("")
  const [majorId, setMajorId] = useState("")
  const [studentForm, setStudentForm] = useState<Record<string, string>>({})
  const [studentSearch, setStudentSearch] = useState("")
  const [rosterStatus, setRosterStatus] = useState("all")
  const [sectionFilters, setSectionFilters] =
    useState<SectionFilters>(noSectionFilters)
  const [addStudentOpen, setAddStudentOpen] = useState(false)
  const [addStudentSectionOpen, setAddStudentSectionOpen] = useState(false)
  const [addStudentSectionId, setAddStudentSectionId] = useState("")
  const [newStudentForm, setNewStudentForm] = useState<Record<string, string>>({
    student_number: "",
    first_name: "",
    middle_name: "",
    last_name: "",
    name_extension: "",
    email: "",
    contact_number: "",
    student_status: "regular",
  })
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
  const rosterQuery = useQuery({
    queryKey: ["academicRegistryRoster", studentsTarget?.id],
    queryFn: async () =>
      (
        await AcademicRegistryService.registryReadSectionStudents({
          path: { section_id: studentsTarget.id },
        })
      ).data,
    enabled: Boolean(studentsTarget),
  })
  const rosterStudents = rosterQuery.data?.data ?? []
  const rosterStatusOptions = useMemo(
    () => [
      { value: "all", label: "All statuses" },
      ...[
        ...new Set<string>(
          rosterStudents.map((student: any) =>
            String(student.student_status ?? ""),
          ),
        ),
      ]
        .filter(Boolean)
        .sort((a, b) => a.localeCompare(b))
        .map((value) => {
          const text = value.replaceAll("_", " ")
          return {
            value,
            label: text.charAt(0).toUpperCase() + text.slice(1),
          }
        }),
    ],
    [rosterStudents],
  )
  const hasRosterFilters = studentSearch.trim() !== "" || rosterStatus !== "all"
  const resetRosterFilters = () => {
    setStudentSearch("")
    setRosterStatus("all")
  }
  const filteredRosterStudents = useMemo(() => {
    const query = studentSearch.trim().toLowerCase()
    const byStatus =
      rosterStatus === "all"
        ? rosterStudents
        : rosterStudents.filter(
            (student: any) => String(student.student_status) === rosterStatus,
          )
    if (!query) return byStatus
    return byStatus.filter((student: any) =>
      [
        student.student_number,
        student.last_name,
        student.first_name,
        student.middle_name,
        student.email,
        student.contact_number,
      ].some((value) =>
        String(value ?? "")
          .toLowerCase()
          .includes(query),
      ),
    )
  }, [rosterStudents, studentSearch, rosterStatus])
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

  const openRoster = (section: any) => {
    setStudentSearch("")
    setRosterStatus("all")
    setStudentsTarget(section)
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

  const openStudent = async (student: any) => {
    setStudentTarget(student)
    try {
      const { data: details }: { data: any } =
        await AcademicRegistryService.registryReadStudentDetails({
          path: { student_id: student.id },
        })
      setStudentTarget({ ...student, ...details })
      setStudentForm(
        Object.fromEntries(
          Object.entries(details).map(([key, value]) => [
            key,
            value == null ? "" : String(value),
          ]),
        ),
      )
      return details
    } catch (error) {
      setStudentTarget(null)
      toast.error(errorMessage(error, "Unable to load student details"))
      return null
    }
  }

  const openStudentQr = async (student: any) => {
    try {
      const { data: details }: { data: any } =
        await AcademicRegistryService.registryReadStudentDetails({
          path: { student_id: student.id },
        })
      if (details.qr_registered !== true || !details.qr_credential_value) {
        toast.error("This student does not have an active QR credential.")
        return
      }
      setQrTarget(details)
    } catch (error) {
      toast.error(errorMessage(error, "Unable to load the student's QR code"))
    }
  }

  const createStudent = useMutation({
    meta: { skipGlobalInvalidation: true },
    mutationFn: () => {
      if (!studentsTarget) throw new Error("Section is required")
      return AcademicRegistryService.registryCreateStudentInSection({
        body: {
          ...newStudentForm,
          section_id: studentsTarget.id,
          academic_year_id: studentsTarget.academic_year_id,
        },
      })
    },
    onSuccess: () => {
      toast.success("Student added")
      setAddStudentOpen(false)
      setNewStudentForm({
        student_number: "",
        first_name: "",
        middle_name: "",
        last_name: "",
        name_extension: "",
        email: "",
        contact_number: "",
        student_status: "regular",
      })
      void Promise.all(
        sectionStudentMutationQueryKeys(
          studentsTarget?.id,
          studentsTarget?.academic_year_id ?? activeAcademicYear?.id,
        ).map((queryKey) => queryClient.invalidateQueries({ queryKey })),
      )
    },
    onError: (error) =>
      toast.error(errorMessage(error, "Unable to add student")),
  })

  const saveStudent = useMutation({
    meta: { skipGlobalInvalidation: true },
    mutationFn: () =>
      AcademicRegistryService.registryUpdateStudentDetails({
        path: { student_id: studentTarget.id },
        body: studentForm,
      }),
    onSuccess: () => {
      toast.success("Student updated")
      setStudentTarget(null)
      void Promise.all(
        sectionStudentMutationQueryKeys(
          studentsTarget?.id,
          studentsTarget?.academic_year_id ?? activeAcademicYear?.id,
        ).map((queryKey) => queryClient.invalidateQueries({ queryKey })),
      )
    },
    onError: (error) =>
      toast.error(errorMessage(error, "Unable to update student")),
  })

  const qrCanvas = useRef<HTMLCanvasElement>(null)
  const downloadStudentQr = () =>
    saveQrPng(
      qrCanvas.current,
      `${qrTarget?.student_number}-QR.png`,
      downloadBlob,
    )

  const archiveStudent = useMutation({
    meta: { skipGlobalInvalidation: true },
    mutationFn: () =>
      StudentsService.deleteStudent({ path: { student_id: deleteTarget.id } }),
    onSuccess: () => {
      toast.success("Student archived")
      setDeleteTarget(null)
      void Promise.all(
        sectionStudentMutationQueryKeys(
          studentsTarget?.id,
          studentsTarget?.academic_year_id ?? activeAcademicYear?.id,
        ).map((queryKey) => queryClient.invalidateQueries({ queryKey })),
      )
    },
    onError: (error) =>
      toast.error(errorMessage(error, "Unable to archive student")),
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

  const rosterColumns: ColumnDef<any>[] = [
    {
      accessorKey: "student_number",
      header: "Student Number",
      cell: ({ row }) => (
        <span className="font-semibold tabular-nums">
          {row.original.student_number}
        </span>
      ),
    },
    {
      id: "full_name",
      header: "Full Name",
      accessorFn: (row) =>
        `${row.last_name}, ${row.first_name}${row.middle_name ? ` ${row.middle_name}` : ""}${row.extension ? ` ${row.extension}` : ""}`,
      cell: ({ row }) => (
        <span className="font-medium">
          {row.original.last_name}, {row.original.first_name}
          {row.original.middle_name ? ` ${row.original.middle_name}` : ""}
          {row.original.extension ? ` ${row.original.extension}` : ""}
        </span>
      ),
    },
    {
      id: "status",
      header: "Status",
      accessorFn: (row) => String(row.student_status).replaceAll("_", " "),
      cell: ({ row }) => (
        <Badge
          variant="outline"
          className={`capitalize ${statusTone(String(row.original.student_status))}`}
        >
          {String(row.original.student_status).replaceAll("_", " ")}
        </Badge>
      ),
    },
    {
      id: "actions",
      header: "Actions",
      cell: ({ row }) => (
        <div className="flex gap-1">
          <Button
            variant="ghost"
            size="icon"
            title="QR Code"
            onClick={() => void openStudentQr(row.original)}
          >
            <QrCode />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            title="Edit student"
            onClick={() => void openStudent(row.original)}
          >
            <Pencil />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            title="Archive student"
            onClick={() => setDeleteTarget(row.original)}
          >
            <Trash2 />
          </Button>
        </div>
      ),
    },
  ]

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

  const sectionColumns: ColumnDef<any>[] = [
    {
      accessorKey: "program_code",
      header: "Course",
      cell: ({ row }) => (
        <span className="font-medium">{row.original.program_code}</span>
      ),
    },
    {
      id: "major",
      header: "Major",
      accessorFn: (row) => row.major_code ?? "",
    },
    {
      accessorKey: "section_code",
      header: "Section",
      cell: ({ row }) => (
        <span className="font-medium">{row.original.section_code}</span>
      ),
    },
    { accessorKey: "year_level", header: "Year Level" },
    { accessorKey: "enrolled", header: "Enrolled" },
    {
      id: "actions",
      header: "Actions",
      cell: ({ row }) => (
        <RowActions
          name={`${row.original.program_code} ${row.original.section_code}`}
          actions={[
            {
              label: "Students",
              title: "Students",
              variant: "tintTeal",
              icon: <UsersRound aria-hidden="true" />,
              onSelect: () => openRoster(row.original),
            },
            {
              label: "Edit",
              title: "Edit",
              variant: "tintBlue",
              icon: <Pencil aria-hidden="true" />,
              onSelect: () => openEdit(row.original),
            },
          ]}
          items={[
            {
              label: "Print preview",
              icon: <Printer aria-hidden="true" />,
              onSelect: () => setPrintTarget(row.original),
            },
            {
              label: "Download",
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
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <p className="text-sm text-muted-foreground">
          Manage academic sections and their year-scoped student enrollments.
        </p>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Button variant="outline" onClick={() => setImportDialog(true)}>
            <FileUp />
            Import students
          </Button>
          <Button
            variant="outline"
            onClick={() => {
              setAddStudentSectionId(sections[0]?.id ?? "")
              setAddStudentSectionOpen(true)
            }}
            disabled={sections.length === 0}
          >
            <Plus />
            Add Student
          </Button>
          <Button variant="cta" size="cta" onClick={openCreate}>
            <Plus />
            Add section
          </Button>
        </div>
      </div>
      {sectionsQuery.isLoading || sectionsQuery.isError ? (
        <DataTable
          columns={sectionColumns}
          data={[]}
          tabs={tabs}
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
          tabs={tabs}
          filters={
            <div className="grid min-w-0 gap-3 sm:grid-cols-2 xl:grid-cols-[2fr_repeat(3,minmax(0,1fr))]">
              <FilterSearch
                className="sm:col-span-2 xl:col-span-1"
                ariaLabel="Search students"
                value={search}
                onChange={onSearchChange}
                placeholder="Student, course, major or section"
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
              ["Course", "Major", "Section", "Year level", "Enrolled"],
              ...rows.map((row) => [
                row.program_code,
                row.major_code ?? "",
                row.section_code,
                row.year_level,
                row.enrolled,
              ]),
            ],
          }}
        />
      )}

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
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {editingSection ? "Edit Section" : "Add Section"}
            </DialogTitle>
            <DialogDescription>
              Course, major, section code, year level, and academic year are
              stored separately.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <span className="text-sm font-medium">Course</span>
              <Select
                value={programId}
                onValueChange={(value) => {
                  setProgramId(value)
                  setMajorId("")
                }}
              >
                <SelectTrigger>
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
            </div>
            <div className="space-y-2">
              <span className="text-sm font-medium">Academic Year</span>
              <Select value={academicYearId} onValueChange={setAcademicYearId}>
                <SelectTrigger>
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
            </div>
            <div className="space-y-2">
              <span className="text-sm font-medium">Year Level</span>
              <Select
                value={yearLevel}
                onValueChange={(value) => {
                  setYearLevel(value)
                  if (value === "1st Year" || value === "2nd Year")
                    setMajorId("")
                }}
              >
                <SelectTrigger>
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
            </div>
            {canChooseMajor && (
              <div className="space-y-2">
                <span className="text-sm font-medium">Major</span>
                <Select value={majorId} onValueChange={setMajorId}>
                  <SelectTrigger>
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
              </div>
            )}
            <div className="space-y-2">
              <span className="text-sm font-medium">Section</span>
              <Input
                value={sectionCode}
                onChange={(event) =>
                  setSectionCode(event.target.value.toUpperCase())
                }
                placeholder="3A"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setSectionDialog(false)}>
              Cancel
            </Button>
            <Button
              onClick={() => saveSection.mutate()}
              disabled={saveSection.isPending}
            >
              {saveSection.isPending ? "Saving…" : "Save section"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(studentsTarget) && !addStudentOpen}
        onOpenChange={(open) => {
          if (!open) {
            setStudentsTarget(null)
            setStudentSearch("")
            setRosterStatus("all")
          }
        }}
      >
        <DialogContent className="!w-[calc(100vw-16px)] sm:!w-[calc(100vw-48px)] !max-w-[1440px] !h-[calc(100dvh-16px)] sm:!h-[calc(100dvh-64px)] !max-h-[calc(100dvh-16px)] sm:!max-h-[900px] overflow-hidden p-0 gap-0">
          <div className="flex h-full min-h-0 flex-col">
            <DialogHeader className="shrink-0 border-b px-4 py-4 pr-12 sm:px-7 sm:py-5 sm:pr-16">
              <div className="flex items-start justify-between gap-6">
                <div className="min-w-0">
                  <DialogTitle className="text-2xl font-semibold tracking-tight">
                    {studentsTarget
                      ? `${studentsTarget.program_code + (studentsTarget.major_code ? ` · ${studentsTarget.major_code}` : "")} ${studentsTarget.section_code}`
                      : "Students"}
                  </DialogTitle>
                  <DialogDescription className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
                    <span>{studentsTarget?.program_code}</span>
                    <span className="text-muted-foreground">·</span>
                    <span>{studentsTarget?.year_level}</span>
                    <span className="text-muted-foreground">·</span>
                    <span>Academic Year {studentsTarget?.academic_year}</span>
                  </DialogDescription>
                </div>
                <div className="shrink-0 rounded-lg border bg-muted/30 px-4 py-2.5 text-center">
                  <div className="text-xl font-semibold tabular-nums">
                    {rosterQuery.isLoading ? "—" : rosterStudents.length}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {rosterStudents.length === 1 ? "Student" : "Students"}
                  </div>
                </div>
              </div>
            </DialogHeader>

            <div className="flex shrink-0 flex-col gap-3 border-b bg-muted/[0.18] px-4 py-3 sm:flex-row sm:items-end sm:px-7 sm:py-4">
              <div className="grid min-w-0 flex-1 gap-3 sm:grid-cols-[2fr_1fr]">
                <FilterSearch
                  value={studentSearch}
                  onChange={setStudentSearch}
                  placeholder="Search by student number or name..."
                />
                <FilterSelect
                  id="section-roster-status-filter"
                  label="Status"
                  value={rosterStatus}
                  onChange={setRosterStatus}
                  options={rosterStatusOptions}
                />
              </div>
              <Button
                className="min-h-11 shrink-0"
                onClick={() => setAddStudentOpen(true)}
              >
                <Plus />
                Add Student
              </Button>
            </div>

            <div className="min-h-0 flex-1 overflow-auto overscroll-contain px-4 sm:px-7">
              {rosterQuery.isLoading ? (
                <div className="space-y-2 py-5">
                  {Array.from({ length: 10 }).map((_, index) => (
                    <div
                      key={index}
                      className="grid grid-cols-[48px_180px_minmax(280px,1.5fr)_180px_150px_120px] items-center gap-4 rounded-md border px-4 py-4"
                    >
                      {Array.from({ length: 6 }).map((__, cell) => (
                        <div
                          key={cell}
                          className="h-4 animate-pulse rounded bg-muted"
                        />
                      ))}
                    </div>
                  ))}
                </div>
              ) : rosterQuery.isError ? (
                <div className="flex min-h-[360px] flex-col items-center justify-center gap-3 text-center">
                  <h3 className="text-lg font-semibold">
                    Unable to load students
                  </h3>
                  <p className="max-w-md text-sm text-muted-foreground">
                    The roster could not be loaded. Check your connection and
                    retry.
                  </p>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => void rosterQuery.refetch()}
                    disabled={rosterQuery.isFetching}
                  >
                    {rosterQuery.isFetching ? "Retrying…" : "Retry"}
                  </Button>
                </div>
              ) : rosterStudents.length === 0 ? (
                <div className="flex min-h-[520px] flex-col items-center justify-center text-center">
                  <div className="mb-4 flex size-14 items-center justify-center rounded-full bg-muted">
                    <UsersRound className="size-7 text-muted-foreground" />
                  </div>
                  <h3 className="text-lg font-semibold">No students yet</h3>
                  <p className="mt-1 max-w-md text-sm text-muted-foreground">
                    This section has no active students for Academic Year{" "}
                    {studentsTarget?.academic_year}.
                  </p>
                  <Button
                    className="mt-5"
                    onClick={() => setAddStudentOpen(true)}
                  >
                    <Plus />
                    Add Student
                  </Button>
                </div>
              ) : (
                <div className="py-4">
                  <DataTable
                    columns={rosterColumns}
                    data={filteredRosterStudents}
                    emptyTitle="No students found"
                    emptyDescription="Try a different search or status."
                    emptyAction={
                      hasRosterFilters ? (
                        <ResetFiltersButton onClick={resetRosterFilters} />
                      ) : undefined
                    }
                    selection={{
                      getRowId: (row: any) => row.id,
                      getRowLabel: (row: any) =>
                        `${row.last_name}, ${row.first_name}`,
                      csvName: "section-students",
                      csvRows: (rows: any[]) => [
                        [
                          "Student number",
                          "Last name",
                          "First name",
                          "Middle name",
                          "Status",
                        ],
                        ...rows.map((row) => [
                          row.student_number,
                          row.last_name,
                          row.first_name,
                          row.middle_name ?? "",
                          String(row.student_status).replaceAll("_", " "),
                        ]),
                      ],
                    }}
                  />
                </div>
              )}
            </div>

            <DialogFooter className="shrink-0 border-t px-4 py-3 sm:px-7">
              <Button variant="outline" onClick={() => setStudentsTarget(null)}>
                Close
              </Button>
            </DialogFooter>
          </div>
        </DialogContent>
      </Dialog>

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
                setStudentsTarget(section)
                setStudentSearch("")
                setRosterStatus("all")
                setAddStudentSectionOpen(false)
                setAddStudentOpen(true)
              }}
            >
              Continue
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={addStudentOpen} onOpenChange={setAddStudentOpen}>
        <DialogContent className="max-w-2xl max-h-[calc(100dvh-1rem)] overflow-y-auto sm:max-h-[calc(100dvh-4rem)]">
          <DialogHeader>
            <DialogTitle>Add Student</DialogTitle>
            <DialogDescription>
              Add a student to {studentsTarget?.program_code}
              {studentsTarget?.major_code
                ? ` ${studentsTarget.major_code}`
                : ""}{" "}
              {studentsTarget?.section_code}.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <span className="text-sm font-medium">Student Number</span>
              <Input
                value={newStudentForm.student_number ?? ""}
                onChange={(event) =>
                  setNewStudentForm((current) => ({
                    ...current,
                    student_number: event.target.value,
                  }))
                }
              />
            </div>
            <div className="space-y-2">
              <span className="text-sm font-medium">Last Name</span>
              <Input
                value={newStudentForm.last_name ?? ""}
                onChange={(event) =>
                  setNewStudentForm((current) => ({
                    ...current,
                    last_name: event.target.value,
                  }))
                }
              />
            </div>
            <div className="space-y-2">
              <span className="text-sm font-medium">First Name</span>
              <Input
                value={newStudentForm.first_name ?? ""}
                onChange={(event) =>
                  setNewStudentForm((current) => ({
                    ...current,
                    first_name: event.target.value,
                  }))
                }
              />
            </div>
            <div className="space-y-2">
              <span className="text-sm font-medium">Middle Name</span>
              <Input
                value={newStudentForm.middle_name ?? ""}
                onChange={(event) =>
                  setNewStudentForm((current) => ({
                    ...current,
                    middle_name: event.target.value,
                  }))
                }
              />
            </div>
            <div className="space-y-2">
              <span className="text-sm font-medium">Extension</span>
              <Input
                value={newStudentForm.name_extension ?? ""}
                onChange={(event) =>
                  setNewStudentForm((current) => ({
                    ...current,
                    name_extension: event.target.value,
                  }))
                }
              />
            </div>
            <div className="space-y-2">
              <span className="text-sm font-medium">Email</span>
              <Input
                value={newStudentForm.email ?? ""}
                onChange={(event) =>
                  setNewStudentForm((current) => ({
                    ...current,
                    email: event.target.value,
                  }))
                }
              />
            </div>
            <div className="space-y-2">
              <span className="text-sm font-medium">Contact Number</span>
              <Input
                value={newStudentForm.contact_number ?? ""}
                onChange={(event) =>
                  setNewStudentForm((current) => ({
                    ...current,
                    contact_number: event.target.value,
                  }))
                }
              />
            </div>
            <div className="space-y-2">
              <span className="text-sm font-medium">Academic Status</span>
              <Select
                value={newStudentForm.student_status}
                onValueChange={(value) =>
                  setNewStudentForm((current) => ({
                    ...current,
                    student_status: value,
                  }))
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="regular">Regular</SelectItem>
                  <SelectItem value="irregular">Irregular</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                setAddStudentOpen(false)
                setStudentsTarget(null)
              }}
            >
              Cancel
            </Button>
            <Button
              onClick={() => createStudent.mutate()}
              disabled={
                createStudent.isPending ||
                !newStudentForm.student_number.trim() ||
                !newStudentForm.first_name.trim() ||
                !newStudentForm.last_name.trim()
              }
            >
              {createStudent.isPending ? "Adding…" : "Add Student"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(studentTarget)}
        onOpenChange={(open) => !open && setStudentTarget(null)}
      >
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Edit Student</DialogTitle>
            <DialogDescription>
              Identity details are separate from the student's academic
              enrollment.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 sm:grid-cols-2">
            {[
              ["student_number", "Student Number"],
              ["last_name", "Last Name"],
              ["first_name", "First Name"],
              ["middle_name", "Middle Name"],
              ["name_extension", "Extension"],
              ["email", "Email"],
              ["contact_number", "Contact Number"],
            ].map(([key, label]) => (
              <div className="space-y-2" key={key}>
                <span className="text-sm font-medium">{label}</span>
                <Input
                  value={studentForm[key] ?? ""}
                  onChange={(event) =>
                    setStudentForm((current) => ({
                      ...current,
                      [key]: event.target.value,
                    }))
                  }
                />
              </div>
            ))}
            <div className="space-y-2">
              <span className="text-sm font-medium">Student Status</span>
              <Select
                value={studentForm.student_status ?? "regular"}
                onValueChange={(value) =>
                  setStudentForm((current) => ({
                    ...current,
                    student_status: value,
                  }))
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="regular">Regular</SelectItem>
                  <SelectItem value="irregular">Irregular</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="rounded-md border p-3 text-sm">
            <div className="font-medium">Credentials</div>
            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              <div className="flex flex-col gap-2 rounded-md bg-muted/40 px-3 py-2">
                <span className="text-muted-foreground">NFC:</span>
                {studentForm.nfc_registered === "true" ? (
                  <div className="space-y-1">
                    <span className="font-medium">Registered</span>
                    {studentForm.nfc_credential_value ? (
                      <p className="break-all font-mono text-xs">
                        {studentForm.nfc_credential_value}
                      </p>
                    ) : null}
                  </div>
                ) : (
                  <span className="text-muted-foreground">Not registered</span>
                )}
                {studentTarget ? (
                  <StudentCredentialsDialog
                    student={studentTarget as StudentPublic}
                  />
                ) : null}
              </div>
              <div className="rounded-md bg-muted/40 px-3 py-2">
                <span className="text-muted-foreground">QR: </span>
                {studentForm.qr_registered === "true" ? (
                  <div className="space-y-2">
                    <span className="font-medium">
                      Registered
                      {studentForm.qr_credential_value
                        ? ` · ${studentForm.qr_credential_value}`
                        : ""}
                    </span>
                    {studentForm.qr_credential_value ? (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="w-full"
                        onClick={() =>
                          setQrTarget({
                            ...studentForm,
                            qr_credential_value:
                              studentForm.qr_credential_value,
                          })
                        }
                      >
                        <QrCode /> View QR Code
                      </Button>
                    ) : null}
                  </div>
                ) : (
                  <span className="text-muted-foreground">Not registered</span>
                )}
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setStudentTarget(null)}>
              Cancel
            </Button>
            <Button
              onClick={() => saveStudent.mutate()}
              disabled={saveStudent.isPending}
            >
              {saveStudent.isPending ? "Saving…" : "Save student"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(qrTarget)}
        onOpenChange={(open) => !open && setQrTarget(null)}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Student QR Code</DialogTitle>
            <DialogDescription>
              Show or save this QR code for event attendance.
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col items-center gap-4">
            <div className="rounded-2xl border bg-white p-4 shadow-sm">
              {qrTarget?.qr_credential_value ? (
                <StudentQrCode
                  value={qrTarget.qr_credential_value}
                  canvasRef={qrCanvas}
                />
              ) : null}
            </div>
            <div className="w-full rounded-md bg-muted/40 px-3 py-2 text-center text-sm">
              <div className="font-medium">
                {qrTarget?.last_name}, {qrTarget?.first_name}
              </div>
              <div className="text-muted-foreground">
                {qrTarget?.student_number}
              </div>
              <div className="mt-1 font-mono text-xs text-muted-foreground">
                {qrTarget?.qr_credential_value}
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setQrTarget(null)}>
              Close
            </Button>
            <Button onClick={downloadStudentQr}>
              <Download /> Download QR
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Archive student?</DialogTitle>
            <DialogDescription>
              The student identity remains in the database. The current
              enrollment will no longer appear in active rosters.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteTarget(null)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={() => archiveStudent.mutate()}
              disabled={archiveStudent.isPending}
            >
              {archiveStudent.isPending ? "Archiving…" : "Archive student"}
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
