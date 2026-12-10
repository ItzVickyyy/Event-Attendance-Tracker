import { useMutation, useQueryClient } from "@tanstack/react-query"
import { Download, QrCode } from "lucide-react"
import { useRef, useState } from "react"
import { toast } from "sonner"
import {
  AcademicRegistryService,
  type StudentPublic,
  StudentsService,
} from "@/client"
import { StudentQrCode, saveQrPng } from "@/components/Common/StudentQrCode"
import { StudentCredentialsDialog } from "@/components/Students/StudentCredentialsDialog"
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
import { useAcademicYear } from "@/context/AcademicYearContext"
import { sectionStudentMutationQueryKeys } from "@/lib/academicRegistryQueryKeys"
import { errorMessage } from "@/lib/errorMessage"

// Name extensions offered in the Edit Student pop-up (a value already saved
// on the student is kept in the list).
const NAME_EXTENSIONS = ["Jr.", "Sr.", "II", "III", "IV", "V"]
const NO_EXTENSION = "none"

function ExtensionSelect({
  value,
  onChange,
}: {
  value: string
  onChange: (value: string) => void
}) {
  return (
    <Select
      value={value || NO_EXTENSION}
      onValueChange={(next) => onChange(next === NO_EXTENSION ? "" : next)}
    >
      <SelectTrigger className="w-full">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={NO_EXTENSION}>None</SelectItem>
        {[...new Set([...NAME_EXTENSIONS, ...(value ? [value] : [])])].map(
          (extension) => (
            <SelectItem key={extension} value={extension}>
              {extension}
            </SelectItem>
          ),
        )}
      </SelectContent>
    </Select>
  )
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement("a")
  anchor.href = url
  anchor.download = filename
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

const emptyNewStudent: Record<string, string> = {
  student_number: "",
  first_name: "",
  middle_name: "",
  last_name: "",
  name_extension: "",
  email: "",
  contact_number: "",
  student_status: "regular",
}

// The student tools of one section (add, edit, QR code, archive), shared by the
// Students popup and the section's students page.
export function useSectionStudentTools(
  section: any | null,
  onAddCancel?: () => void,
) {
  const queryClient = useQueryClient()
  const { activeAcademicYear } = useAcademicYear()
  const [studentTarget, setStudentTarget] = useState<any>(null)
  const [deleteTarget, setDeleteTarget] = useState<any>(null)
  const [qrTarget, setQrTarget] = useState<any>(null)
  const [studentForm, setStudentForm] = useState<Record<string, string>>({})
  const [addStudentOpen, setAddStudentOpen] = useState(false)
  const [newStudentForm, setNewStudentForm] =
    useState<Record<string, string>>(emptyNewStudent)

  const invalidationKeys = () => [
    ...sectionStudentMutationQueryKeys(
      section?.id,
      section?.academic_year_id ?? activeAcademicYear?.id,
    ),
    ["students"] as const,
  ]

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
      if (!section) throw new Error("Section is required")
      return AcademicRegistryService.registryCreateStudentInSection({
        body: {
          ...newStudentForm,
          section_id: section.id,
          academic_year_id: section.academic_year_id,
        },
      })
    },
    onSuccess: () => {
      toast.success("Student added")
      setAddStudentOpen(false)
      setNewStudentForm(emptyNewStudent)
      void Promise.all(
        invalidationKeys().map((queryKey) =>
          queryClient.invalidateQueries({ queryKey }),
        ),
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
        invalidationKeys().map((queryKey) =>
          queryClient.invalidateQueries({ queryKey }),
        ),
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
        invalidationKeys().map((queryKey) =>
          queryClient.invalidateQueries({ queryKey }),
        ),
      )
    },
    onError: (error) =>
      toast.error(errorMessage(error, "Unable to archive student")),
  })

  const dialogs = (
    <>
      <Dialog open={addStudentOpen} onOpenChange={setAddStudentOpen}>
        <DialogContent className="max-h-[calc(100dvh-1rem)] overflow-y-auto sm:max-h-[calc(100dvh-4rem)] sm:max-w-4xl">
          <DialogHeader>
            <DialogTitle>Add Student</DialogTitle>
            <DialogDescription>
              Add a student to {section?.program_code}
              {section?.major_code ? ` ${section.major_code}` : ""}{" "}
              {section?.section_code}.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {(
              [
                ["first_name", "First Name"],
                ["middle_name", "Middle Name"],
                ["last_name", "Last Name"],
              ] as const
            ).map(([key, label]) => (
              <div className="space-y-2" key={key}>
                <span className="text-sm font-medium">{label}</span>
                <Input
                  value={newStudentForm[key] ?? ""}
                  onChange={(event) =>
                    setNewStudentForm((current) => ({
                      ...current,
                      [key]: event.target.value,
                    }))
                  }
                />
              </div>
            ))}
            <div className="space-y-2">
              <span className="text-sm font-medium">Extension</span>
              <ExtensionSelect
                value={newStudentForm.name_extension ?? ""}
                onChange={(value) =>
                  setNewStudentForm((current) => ({
                    ...current,
                    name_extension: value,
                  }))
                }
              />
            </div>
            {(
              [
                ["student_number", "Student Number"],
                ["email", "Email"],
                ["contact_number", "Contact Number"],
              ] as const
            ).map(([key, label]) => (
              <div className="space-y-2" key={key}>
                <span className="text-sm font-medium">{label}</span>
                <Input
                  value={newStudentForm[key] ?? ""}
                  onChange={(event) =>
                    setNewStudentForm((current) => ({
                      ...current,
                      [key]: event.target.value,
                    }))
                  }
                />
              </div>
            ))}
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
                <SelectTrigger className="w-full">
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
                onAddCancel?.()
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
        <DialogContent className="sm:max-w-4xl">
          <DialogHeader>
            <DialogTitle>Edit Student</DialogTitle>
            <DialogDescription>
              Identity details are separate from the student's academic
              enrollment.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              ["first_name", "First Name"],
              ["middle_name", "Middle Name"],
              ["last_name", "Last Name"],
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
              <span className="text-sm font-medium">Extension</span>
              <ExtensionSelect
                value={studentForm.name_extension ?? ""}
                onChange={(value) =>
                  setStudentForm((current) => ({
                    ...current,
                    name_extension: value,
                  }))
                }
              />
            </div>
            {[
              ["student_number", "Student Number"],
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
                <SelectTrigger className="w-full">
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
    </>
  )

  return {
    addStudentOpen,
    setAddStudentOpen,
    openStudent,
    openStudentQr,
    askArchive: setDeleteTarget,
    dialogs,
  }
}
