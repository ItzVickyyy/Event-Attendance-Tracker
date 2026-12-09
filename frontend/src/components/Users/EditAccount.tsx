import { useQuery } from "@tanstack/react-query"
import { useState } from "react"
import { toast } from "sonner"
import {
  AcademicRegistryService,
  type UserRole,
  UsersService,
  type UserUpdate,
} from "@/client"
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
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { errorMessage } from "@/lib/errorMessage"
import {
  type OfficerPosition,
  type OfficerUser,
  roleLabel,
  superAdminAccountRoles,
} from "./shared"

export function EditAccount({
  user,
  positions,
  isSuperAdmin,
  active,
  scan,
  initialRole,
  editableRoles,
  onClose,
  onDismiss,
  onSaved,
}: {
  user: OfficerUser
  positions: OfficerPosition[]
  isSuperAdmin: boolean
  active: boolean
  scan: boolean
  initialRole: UserRole
  editableRoles: UserRole[]
  onClose: () => void
  onDismiss: () => void
  onSaved: () => void
}) {
  const [savingDetails, setSavingDetails] = useState(false)
  const [editName, setEditName] = useState(user.full_name ?? "")
  const [editEmail, setEditEmail] = useState(user.email)
  const [editStudentNumber, setEditStudentNumber] = useState(
    user.student_number ?? "",
  )
  const [editFirstName, setEditFirstName] = useState(user.first_name ?? "")
  const [editMiddleInitial, setEditMiddleInitial] = useState(
    user.middle_name ?? "",
  )
  const [editLastName, setEditLastName] = useState(user.last_name ?? "")
  const [editExtension, setEditExtension] = useState(user.name_extension ?? "")
  const [editOrganization, setEditOrganization] = useState(
    user.organization ?? "CCS Student Council",
  )
  const [editAcademicYearId, setEditAcademicYearId] = useState(
    user.academic_year_id ?? "",
  )
  const [editSectionId, setEditSectionId] = useState(user.section_id ?? "")
  const [editPositionId, setEditPositionId] = useState(user.position_id ?? "")
  const [editRole, setEditRole] = useState<UserRole>(initialRole)
  const hasOfficerProfile = Boolean(
    user.student_number || user.position_id || user.organization,
  )
  const editAccountRoles: UserRole[] = [
    ...superAdminAccountRoles,
    "class_representative",
  ]
  const yearsQuery = useQuery({
    queryKey: ["edit-officer-account-years"],
    queryFn: async () =>
      (await AcademicRegistryService.registryReadAcademicYears()).data,
    enabled: isSuperAdmin,
  })
  const sectionsQuery = useQuery({
    queryKey: ["edit-officer-account-sections", editAcademicYearId],
    queryFn: async () =>
      (
        await AcademicRegistryService.registryReadSections({
          query: { academic_year_id: editAcademicYearId },
        })
      ).data,
    enabled: isSuperAdmin && Boolean(editAcademicYearId),
  })
  const saveDetails = async () => {
    setSavingDetails(true)
    try {
      const payload: UserUpdate = {
        email: editEmail.trim(),
        role: editRole,
        is_active: active,
      }
      if (isSuperAdmin) {
        payload.can_scan = editRole === "class_representative" ? false : scan
        payload.is_superuser = editRole === "super_admin"
        if (hasOfficerProfile) {
          Object.assign(payload, {
            student_number: editStudentNumber.trim(),
            first_name: editFirstName.trim(),
            middle_name: editMiddleInitial.trim() || null,
            last_name: editLastName.trim(),
            name_extension: editExtension.trim() || null,
            organization: editOrganization.trim(),
            position_id: editPositionId,
          })
        }
        if (
          editRole === "class_representative" &&
          user.role !== "class_representative"
        ) {
          payload.academic_year_id = editAcademicYearId
          payload.section_id = editSectionId
        } else if (hasOfficerProfile && editAcademicYearId && editSectionId) {
          payload.academic_year_id = editAcademicYearId
          payload.section_id = editSectionId
        }
      } else {
        payload.full_name = editName.trim()
      }
      await UsersService.updateUser({
        path: { user_id: user.id },
        body: payload,
      })
      toast.success("Account details updated")
      onClose()
      onSaved()
    } catch (error) {
      toast.error(errorMessage(error, "Unable to update account"))
    } finally {
      setSavingDetails(false)
    }
  }
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onDismiss()
      }}
    >
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>
            {isSuperAdmin ? "Edit Student Council Officer" : "Edit account"}
          </DialogTitle>
          <DialogDescription>
            Update the same account details available when creating this
            account.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          {isSuperAdmin ? (
            <>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label>Student ID *</Label>
                  <Input
                    value={editStudentNumber}
                    onChange={(event) =>
                      setEditStudentNumber(event.target.value)
                    }
                    required
                  />
                </div>
                <div className="space-y-2">
                  <Label>First Name *</Label>
                  <Input
                    value={editFirstName}
                    onChange={(event) => setEditFirstName(event.target.value)}
                    required
                  />
                </div>
                <div className="space-y-2">
                  <Label>Middle Initial</Label>
                  <Input
                    value={editMiddleInitial}
                    onChange={(event) =>
                      setEditMiddleInitial(event.target.value)
                    }
                    maxLength={5}
                    placeholder="Optional"
                  />
                </div>
                <div className="space-y-2">
                  <Label>Last Name *</Label>
                  <Input
                    value={editLastName}
                    onChange={(event) => setEditLastName(event.target.value)}
                    required
                  />
                </div>
                <div className="space-y-2 sm:col-span-2">
                  <Label>Extension</Label>
                  <Input
                    value={editExtension}
                    onChange={(event) => setEditExtension(event.target.value)}
                    placeholder="Jr., Sr., III (optional)"
                  />
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label>Academic Year *</Label>
                  <Select
                    value={editAcademicYearId}
                    onValueChange={(value) => {
                      setEditAcademicYearId(value)
                      setEditSectionId("")
                    }}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Select academic year" />
                    </SelectTrigger>
                    <SelectContent>
                      {(yearsQuery.data?.data ?? []).map((year) => (
                        <SelectItem key={year.id} value={year.id}>
                          {year.label}
                          {year.is_current ? " (Default)" : ""}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>Section *</Label>
                  <Select
                    value={editSectionId}
                    onValueChange={setEditSectionId}
                    disabled={!editAcademicYearId}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Select section" />
                    </SelectTrigger>
                    <SelectContent>
                      {(sectionsQuery.data?.data ?? []).map((section) => (
                        <SelectItem key={section.id} value={section.id}>
                          {section.program_code} {section.section_name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="space-y-2">
                <Label>Email *</Label>
                <Input
                  type="email"
                  value={editEmail}
                  onChange={(event) => setEditEmail(event.target.value)}
                  required
                />
              </div>
              <div className="space-y-2">
                <Label>Organization *</Label>
                <Input
                  value={editOrganization}
                  onChange={(event) => setEditOrganization(event.target.value)}
                  required
                />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label>System Role *</Label>
                  <Select
                    value={editRole}
                    onValueChange={(value) => setEditRole(value as UserRole)}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {editAccountRoles.map((item) => (
                        <SelectItem key={item} value={item}>
                          {roleLabel(item)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>Position *</Label>
                  <Select
                    value={editPositionId}
                    onValueChange={setEditPositionId}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Select officer position" />
                    </SelectTrigger>
                    <SelectContent>
                      {positions
                        .filter((item) => item.is_active)
                        .map((item) => (
                          <SelectItem key={item.id} value={item.id}>
                            {item.name}
                          </SelectItem>
                        ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </>
          ) : (
            <>
              <div className="space-y-2">
                <Label>Full Name</Label>
                <Input
                  value={editName}
                  onChange={(event) => setEditName(event.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label>Email *</Label>
                <Input
                  type="email"
                  value={editEmail}
                  onChange={(event) => setEditEmail(event.target.value)}
                  required
                />
              </div>
              <div className="space-y-2">
                <Label>Role</Label>
                <Select
                  value={editRole}
                  onValueChange={(value) => setEditRole(value as UserRole)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {editableRoles.map((item) => (
                      <SelectItem key={item} value={item}>
                        {roleLabel(item)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </>
          )}
        </div>
        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => onClose()}
            disabled={savingDetails}
          >
            Cancel
          </Button>
          <Button
            disabled={
              savingDetails ||
              !editEmail.trim() ||
              (isSuperAdmin &&
                hasOfficerProfile &&
                (!editStudentNumber.trim() ||
                  !editFirstName.trim() ||
                  !editLastName.trim() ||
                  !editPositionId ||
                  !editOrganization.trim())) ||
              (isSuperAdmin &&
                editRole === "class_representative" &&
                user.role !== "class_representative" &&
                (!editAcademicYearId || !editSectionId))
            }
            onClick={() => void saveDetails()}
          >
            {savingDetails ? "Saving…" : "Save Changes"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
