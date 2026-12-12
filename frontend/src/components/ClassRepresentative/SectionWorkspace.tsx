import { useQuery, useQueryClient } from "@tanstack/react-query"
import type { ColumnDef } from "@tanstack/react-table"
import {
  Archive,
  CheckCircle2,
  CreditCard,
  Download,
  Loader2,
  Pencil,
  Plus,
  QrCode,
  Wifi,
} from "lucide-react"
import { useEffect, useRef, useState } from "react"
import { toast } from "sonner"
import {
  AcademicRegistryService,
  AttendeeCredentialsService,
  ClassRepresentativesService,
  type StudentStatus,
  StudentsService,
} from "@/client"
import { DataTable } from "@/components/Common/DataTable"
import {
  FilterSearch,
  FilterSelect,
  ResetFiltersButton,
} from "@/components/Common/FilterControls"
import { PersonCell } from "@/components/Common/PersonCell"
import { RowActions } from "@/components/Common/RowActions"
import { StudentQrCode, saveQrPng } from "@/components/Common/StudentQrCode"
import { statusTone } from "@/components/Common/statusStyles"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { useAcademicYear } from "@/context/AcademicYearContext"
import { errorMessage } from "@/lib/errorMessage"
import { classRepresentativeStudentRelatedQueryKeys } from "@/lib/studentQueryKeys"

type StudentPage = {
  data: any[]
  count: number
  filtered_count: number
  registered_count: number
  unregistered_count: number
}

const CARD_OPTIONS = [
  { value: "all", label: "All cards" },
  { value: "registered", label: "Registered" },
  { value: "unregistered", label: "Not registered" },
] as const

const STATUS_OPTIONS = [
  { value: "all", label: "All statuses" },
  { value: "regular", label: "Regular" },
  { value: "irregular", label: "Irregular" },
  { value: "inactive", label: "Inactive" },
  { value: "graduated", label: "Graduated" },
  { value: "transferred", label: "Transferred" },
] as const

const emptyForm = {
  student_number: "",
  first_name: "",
  middle_name: "",
  last_name: "",
  extension: "",
  email: "",
  contact_number: "",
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

export function ClassRepresentativeSectionWorkspace() {
  const { activeAcademicYear } = useAcademicYear()
  const client = useQueryClient()
  const [search, setSearch] = useState("")
  const [debouncedSearch, setDebouncedSearch] = useState("")
  const [page, setPage] = useState(0)
  const [cardStatus, setCardStatus] = useState("all")
  const [studentStatus, setStudentStatus] = useState("all")
  const hasFilters =
    search.trim() !== "" || cardStatus !== "all" || studentStatus !== "all"
  const resetFilters = () => {
    setSearch("")
    setDebouncedSearch("")
    setCardStatus("all")
    setStudentStatus("all")
    setPage(0)
  }

  useEffect(() => {
    const timeout = window.setTimeout(
      () => setDebouncedSearch(search.trim()),
      250,
    )
    return () => window.clearTimeout(timeout)
  }, [search])
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editing, setEditing] = useState<any>(null)
  const [form, setForm] = useState(emptyForm)
  const [qrTarget, setQrTarget] = useState<any>(null)
  const [cardTarget, setCardTarget] = useState<any>(null)
  const [cardUid, setCardUid] = useState("")
  const [scanningCard, setScanningCard] = useState(false)
  const [savingCard, setSavingCard] = useState(false)

  const assignment = useQuery({
    queryKey: ["class-representative-assignment", activeAcademicYear?.id],
    queryFn: async () =>
      (
        await ClassRepresentativesService.representativesReadMyAssignment({
          query: { academic_year_id: activeAcademicYear!.id },
        })
      ).data as any,
    enabled: Boolean(activeAcademicYear),
  })
  const pageSize = 25
  const students = useQuery({
    queryKey: [
      "class-representative-students",
      activeAcademicYear?.id,
      debouncedSearch,
      page,
      cardStatus,
      studentStatus,
    ],
    queryFn: async (): Promise<StudentPage> => {
      if (!activeAcademicYear) {
        return {
          data: [],
          count: 0,
          filtered_count: 0,
          registered_count: 0,
          unregistered_count: 0,
        }
      }
      const response =
        await ClassRepresentativesService.representativesReadMyStudents({
          query: {
            academic_year_id: activeAcademicYear.id,
            skip: page * pageSize,
            limit: pageSize,
            search: debouncedSearch || undefined,
            card_status:
              cardStatus === "all"
                ? undefined
                : (cardStatus as "registered" | "unregistered"),
            student_status:
              studentStatus === "all"
                ? undefined
                : (studentStatus as StudentStatus),
          },
          headers: { "X-Academic-Year-ID": activeAcademicYear.id },
        })
      return response.data as StudentPage
    },
    enabled: Boolean(activeAcademicYear),
  })

  const openCardRegistration = (student: any) => {
    setCardTarget(student)
    setCardUid("")
  }

  const scanCardUid = async () => {
    if (!("NDEFReader" in window)) {
      toast.error(
        "Web NFC is not supported on this device. Use Chrome on Android or enter the UID manually.",
      )
      return
    }
    let reader: any
    let timeoutId: number | undefined
    setScanningCard(true)
    try {
      reader = new (window as any).NDEFReader()
      await reader.scan()
      const captured = await new Promise<string>((resolve, reject) => {
        const cleanup = () => {
          reader.removeEventListener("reading", onReading)
          if (timeoutId !== undefined) window.clearTimeout(timeoutId)
        }
        const onReading = (event: any) => {
          const serial =
            typeof event.serialNumber === "string"
              ? event.serialNumber.trim()
              : ""
          let textRecord = ""
          for (const record of event.message?.records ?? []) {
            if (
              record.recordType !== "text" ||
              !(record.data instanceof DataView)
            )
              continue
            const data = record.data
            if (!data.byteLength) continue
            const status = data.getUint8(0)
            const start = 1 + (status & 0x3f)
            if (start < data.byteLength) {
              textRecord = new TextDecoder(
                (status & 0x80) !== 0 ? "utf-16" : "utf-8",
              )
                .decode(
                  new Uint8Array(
                    data.buffer,
                    data.byteOffset + start,
                    data.byteLength - start,
                  ),
                )
                .trim()
              if (textRecord) break
            }
          }
          const value = textRecord || serial
          if (!value) return
          cleanup()
          resolve(value.toUpperCase())
        }
        reader.addEventListener("reading", onReading)
        timeoutId = window.setTimeout(() => {
          cleanup()
          reject(
            new Error(
              "No NFC identifier was received within 30 seconds. Try again or enter the UID manually.",
            ),
          )
        }, 30000)
      })
      setCardUid(captured)
      toast.success("Card UID captured. Review it and save the registration.")
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Unable to read NFC card",
      )
    } finally {
      if (timeoutId !== undefined) window.clearTimeout(timeoutId)
      setScanningCard(false)
    }
  }

  const registerCardUid = async () => {
    if (!cardTarget || !activeAcademicYear) return
    const value = cardUid.trim().toUpperCase()
    if (!value) {
      toast.error("Enter the student's Card UID first")
      return
    }
    setSavingCard(true)
    try {
      if (!cardTarget.attendee_id) {
        throw new Error(
          "This student has no attendee record. Ask the Student Council to review the student record.",
        )
      }
      await AttendeeCredentialsService.credentialsCreateAttendeeCredential({
        body: {
          attendee_id: cardTarget.attendee_id,
          credential_type: "nfc",
          credential_value: value,
          is_active: true,
        },
      })
      toast.success("Card UID registered successfully")
      setCardTarget(null)
      setCardUid("")
      await client.invalidateQueries({
        queryKey: ["class-representative-students"],
      })
    } catch (error) {
      toast.error(errorMessage(error, "Unable to register Card UID"))
    } finally {
      setSavingCard(false)
    }
  }

  const openStudentQr = async (student: any) => {
    try {
      const { data: details }: { data: any } =
        await AcademicRegistryService.registryReadStudentDetails({
          path: { student_id: student.id },
          query: { academic_year_id: activeAcademicYear!.id },
        })
      if (details?.qr_registered !== true || !details?.qr_credential_value) {
        toast.error("This student does not have an active QR credential.")
        return
      }
      setQrTarget(details)
    } catch (error) {
      toast.error(errorMessage(error, "Unable to load the student's QR code"))
    }
  }

  const qrCanvas = useRef<HTMLCanvasElement>(null)
  const downloadStudentQr = () =>
    saveQrPng(
      qrCanvas.current,
      `${qrTarget?.student_number}-QR.png`,
      downloadBlob,
    )

  const save = async () => {
    const query = { academic_year_id: activeAcademicYear?.id }
    const body = {
      ...form,
      name_extension: form.extension,
      enrollment_id: editing?.enrollment_id,
    }
    if (editing) {
      await AcademicRegistryService.registryUpdateStudentDetails({
        path: { student_id: editing.id },
        query,
        body,
      })
    } else {
      await ClassRepresentativesService.representativesCreateMyStudent({
        query,
        body,
      })
    }
    toast.success(editing ? "Student updated" : "Student added")
    setDialogOpen(false)
    setEditing(null)
    setForm(emptyForm)
    await Promise.all(
      classRepresentativeStudentRelatedQueryKeys().map((queryKey) =>
        client.invalidateQueries({ queryKey }),
      ),
    )
  }

  const archive = async (student: any) => {
    if (
      !window.confirm(
        `Archive ${student.first_name} ${student.last_name} from your section?`,
      )
    )
      return
    try {
      await StudentsService.deleteStudent({
        path: { student_id: student.id },
        query: { academic_year_id: activeAcademicYear!.id },
      })
    } catch (error) {
      toast.error(errorMessage(error, "Unable to archive student"))
      return
    }
    toast.success("Student archived")
    await Promise.all(
      classRepresentativeStudentRelatedQueryKeys().map((queryKey) =>
        client.invalidateQueries({ queryKey }),
      ),
    )
  }

  const filtered = students.data?.data ?? []
  const section = assignment.data
  const studentColumns: ColumnDef<any>[] = [
    {
      id: "name",
      header: "Student",
      accessorFn: (student) =>
        [student.last_name, student.first_name, student.middle_name]
          .filter(Boolean)
          .join(", "),
      cell: ({ row }) => (
        <PersonCell
          name={[row.original.last_name, row.original.first_name]
            .filter(Boolean)
            .join(", ")}
          id={row.original.student_number}
          email={row.original.email}
        />
      ),
    },
    {
      id: "card",
      header: "Card UID",
      accessorFn: (student) => (student.card_uid_registered ? 1 : 0),
      cell: ({ row }) =>
        row.original.card_uid_registered ? (
          <span className="inline-flex items-center gap-1 text-sm text-emerald-700 dark:text-emerald-400">
            <CheckCircle2 className="size-4" /> Registered
          </span>
        ) : (
          <span className="text-sm text-muted-foreground">Not registered</span>
        ),
    },
    {
      accessorKey: "student_status",
      header: "Status",
      cell: ({ row }) =>
        row.original.student_status ? (
          <Badge
            variant="outline"
            className={`capitalize ${statusTone(row.original.student_status)}`}
          >
            {String(row.original.student_status).replaceAll("_", " ")}
          </Badge>
        ) : (
          <span className="text-muted-foreground">—</span>
        ),
    },
    {
      id: "actions",
      header: "Actions",
      cell: ({ row }) => {
        const student = row.original
        return (
          <RowActions
            name={student.student_number}
            actions={[
              {
                label: "Edit",
                title: "Edit student",
                variant: "tintBlue",
                icon: <Pencil aria-hidden="true" />,
                onSelect: () => {
                  setEditing(student)
                  setForm({
                    student_number: student.student_number,
                    first_name: student.first_name,
                    middle_name: student.middle_name ?? "",
                    last_name: student.last_name,
                    extension: student.extension ?? "",
                    email: student.email ?? "",
                    contact_number: student.contact_number ?? "",
                  })
                  setDialogOpen(true)
                },
              },
              {
                label: "QR Code",
                title: "QR Code",
                variant: "tintViolet",
                icon: <QrCode aria-hidden="true" />,
                onSelect: () => void openStudentQr(student),
              },
              {
                label: "Register Card",
                title: student.card_uid_registered
                  ? "Card already registered"
                  : "Register Card UID",
                variant: "tintGreen",
                icon: <CreditCard aria-hidden="true" />,
                disabled: student.card_uid_registered,
                onSelect: () => openCardRegistration(student),
              },
            ]}
            items={[
              {
                label: "Archive student",
                title: "Archive student",
                destructive: true,
                icon: <Archive aria-hidden="true" />,
                onSelect: () => void archive(student),
              },
            ]}
          />
        )
      },
    },
  ]

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm text-muted-foreground">Students</p>
          <h1 className="text-3xl font-semibold tracking-tight">
            {section
              ? `${section.program_code} ${section.section_name ?? section.section_code}`
              : "My Section"}
          </h1>
          <p className="text-sm text-muted-foreground">
            Academic Year {section?.academic_year}
          </p>
        </div>
        <Button
          variant="cta"
          size="cta"
          onClick={() => {
            setEditing(null)
            setForm(emptyForm)
            setDialogOpen(true)
          }}
        >
          <Plus />
          Add student
        </Button>
      </div>
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center justify-between">
            <span>Students</span>
            <span className="text-sm font-normal text-muted-foreground">
              {students.data?.count ?? 0} students
            </span>
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-lg border p-3">
              <p className="text-sm text-muted-foreground">Total students</p>
              <p className="text-2xl font-semibold">
                {students.data?.count ?? 0}
              </p>
            </div>
            <div className="rounded-lg border p-3">
              <p className="text-sm text-muted-foreground">Registered cards</p>
              <p className="text-2xl font-semibold">
                {students.data?.registered_count ?? 0}
              </p>
            </div>
            <div className="rounded-lg border p-3">
              <p className="text-sm text-muted-foreground">Remaining</p>
              <p className="text-2xl font-semibold">
                {students.data?.unregistered_count ?? 0}
              </p>
            </div>
          </div>
          <div className="grid min-w-0 gap-3 sm:grid-cols-2 xl:grid-cols-[2fr_1fr_1fr]">
            <FilterSearch
              className="sm:col-span-2 xl:col-span-1"
              ariaLabel="Search students"
              value={search}
              onChange={(value) => {
                setSearch(value)
                setPage(0)
              }}
              placeholder="Search by student number or full name"
            />
            <FilterSelect
              id="class-rep-card-filter"
              label="Card"
              value={cardStatus}
              onChange={(value) => {
                setCardStatus(value)
                setPage(0)
              }}
              options={CARD_OPTIONS}
            />
            <FilterSelect
              id="class-rep-status-filter"
              label="Status"
              value={studentStatus}
              onChange={(value) => {
                setStudentStatus(value)
                setPage(0)
              }}
              options={STATUS_OPTIONS}
            />
          </div>
          {students.isLoading ? (
            <p className="py-8 text-center text-sm text-muted-foreground">
              Loading students…
            </p>
          ) : (
            <DataTable
              columns={studentColumns}
              data={filtered}
              emptyTitle="No students found"
              emptyDescription="Try a different search or filter."
              emptyAction={
                hasFilters ? (
                  <ResetFiltersButton onClick={resetFilters} />
                ) : undefined
              }
              manual={{
                total: students.data?.filtered_count ?? 0,
                pageIndex: page,
                pageSize,
                onPageChange: setPage,
              }}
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
                    "Email",
                    "Card",
                    "Status",
                  ],
                  ...rows.map((row) => [
                    row.student_number,
                    row.last_name,
                    row.first_name,
                    row.middle_name ?? "",
                    row.email ?? "",
                    row.card_uid_registered ? "Registered" : "Not registered",
                    row.student_status,
                  ]),
                ],
              }}
            />
          )}
        </CardContent>
      </Card>
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>
              {editing ? "Edit Student" : "Add Student"}
            </DialogTitle>
          </DialogHeader>
          <div className="grid gap-4 sm:grid-cols-2">
            {Object.keys(form).map((field) => (
              <div className="space-y-2" key={field}>
                <Label htmlFor={field}>
                  {field.replaceAll("_", " ")}
                  {["student_number", "first_name", "last_name"].includes(field)
                    ? " *"
                    : ""}
                </Label>
                <Input
                  id={field}
                  value={form[field as keyof typeof form]}
                  onChange={(e) =>
                    setForm({ ...form, [field]: e.target.value })
                  }
                />
              </div>
            ))}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>
              Cancel
            </Button>
            <Button onClick={() => void save()}>
              {editing ? "Save changes" : "Add student"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(cardTarget)}
        onOpenChange={(open) => !open && !savingCard && setCardTarget(null)}
      >
        <DialogContent className="w-[calc(100vw-2rem)] max-h-[85dvh] max-w-md overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Register Student Card UID</DialogTitle>
            <DialogDescription>
              Register the NFC card for {cardTarget?.first_name}{" "}
              {cardTarget?.last_name} ({cardTarget?.student_number}). You can
              scan the physical card or enter a UID provided by the student.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="class-rep-card-uid">Card UID</Label>
              <Input
                id="class-rep-card-uid"
                value={cardUid}
                onChange={(event) => setCardUid(event.target.value)}
                placeholder="Enter or scan the Card UID"
                autoComplete="off"
                className="font-mono"
                maxLength={255}
              />
            </div>
            <Button
              type="button"
              variant="outline"
              className="w-full"
              onClick={() => void scanCardUid()}
              disabled={scanningCard || savingCard}
            >
              {scanningCard ? <Loader2 className="animate-spin" /> : <Wifi />}
              {scanningCard ? "Waiting for card…" : "Scan physical card"}
            </Button>
            <p className="text-xs text-muted-foreground">
              Scanning requires a supported NFC device and browser. Manual entry
              is available on any device.
            </p>
          </div>
          <DialogFooter className="flex-col-reverse sm:flex-row">
            <Button
              variant="outline"
              onClick={() => setCardTarget(null)}
              disabled={savingCard}
            >
              Cancel
            </Button>
            <Button
              onClick={() => void registerCardUid()}
              disabled={savingCard || scanningCard || !cardUid.trim()}
            >
              {savingCard ? (
                <Loader2 className="animate-spin" />
              ) : (
                <CreditCard />
              )}
              {savingCard ? "Saving…" : "Register Card UID"}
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
              <Download />
              Download QR
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
