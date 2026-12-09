import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { Plus } from "lucide-react"
import { useEffect, useState } from "react"
import { toast } from "sonner"
import { AcademicRegistryService, type UserRole, UsersService } from "@/client"
import {
  adminAccountRoles,
  roleLabel,
  superAdminAccountRoles,
} from "@/components/Users/shared"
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
import { useOfficerPositions } from "./useOfficerPositions"

export function AddAccount({ isSuperAdmin }: { isSuperAdmin: boolean }) {
  const qc = useQueryClient()
  const accountRoles = isSuperAdmin ? superAdminAccountRoles : adminAccountRoles
  const [createOpen, setCreateOpen] = useState(false)
  const [studentNumber, setStudentNumber] = useState("")
  const [firstName, setFirstName] = useState("")
  const [middleInitial, setMiddleInitial] = useState("")
  const [lastName, setLastName] = useState("")
  const [extension, setExtension] = useState("")
  const [organization, setOrganization] = useState("CCS Student Council")
  const [name, setName] = useState("")
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [role, setRole] = useState<UserRole>("student")
  const [academicYearId, setAcademicYearId] = useState("")
  const [sectionId, setSectionId] = useState("")
  const [positionId, setPositionId] = useState("")
  const yearsQuery = useQuery({
    queryKey: ["officer-account-academic-years"],
    queryFn: async () =>
      (await AcademicRegistryService.registryReadAcademicYears()).data,
    enabled: isSuperAdmin,
  })
  const sectionsQuery = useQuery({
    queryKey: ["officer-account-sections", academicYearId],
    queryFn: async () =>
      (
        await AcademicRegistryService.registryReadSections({
          query: { academic_year_id: academicYearId },
        })
      ).data,
    enabled: isSuperAdmin && Boolean(academicYearId),
  })
  const positionsQuery = useOfficerPositions()
  const { positions } = positionsQuery

  useEffect(() => {
    if (!academicYearId && yearsQuery.data?.data.length) {
      const preferred =
        yearsQuery.data.data.find((year) => year.is_current) ??
        yearsQuery.data.data[0]
      setAcademicYearId(preferred.id)
    }
  }, [academicYearId, yearsQuery.data])
  useEffect(() => {
    if (!positionId && positionsQuery.data?.data.length) {
      const preferred = positionsQuery.data.data.find(
        (position) => position.is_active,
      )
      if (preferred) setPositionId(preferred.id)
    }
  }, [positionId, positionsQuery.data])

  const createMutation = useMutation({
    meta: { skipGlobalInvalidation: true },
    mutationFn: async () => {
      if (isSuperAdmin) {
        return UsersService.createOfficerAccount({
          body: {
            student_number: studentNumber.trim(),
            first_name: firstName.trim(),
            middle_initial: middleInitial.trim() || null,
            last_name: lastName.trim(),
            extension: extension.trim() || null,
            academic_year_id: academicYearId,
            section_id: sectionId,
            email: email.trim(),
            organization: organization.trim(),
            role,
            position_id: positionId,
          },
        })
      }
      return UsersService.createUser({
        body: {
          email: email.trim(),
          password,
          full_name: name.trim() || undefined,
          role,
          is_active: true,
        },
      })
    },
    onSuccess: () => {
      toast.success("Account created")
      setCreateOpen(false)
      resetForm()
      void qc.invalidateQueries({ queryKey: ["admin-users"] })
    },
    onError: (error) =>
      toast.error(errorMessage(error, "Unable to create account")),
  })

  function resetForm() {
    setStudentNumber("")
    setFirstName("")
    setMiddleInitial("")
    setLastName("")
    setExtension("")
    setOrganization("CCS Student Council")
    setName("")
    setEmail("")
    setPassword("")
    setRole(isSuperAdmin ? "admin" : "student")
    setSectionId("")
  }

  return (
    <>
      <Button
        variant="cta"
        size="cta"
        onClick={() => {
          resetForm()
          setCreateOpen(true)
        }}
      >
        <Plus />
        Add account
      </Button>
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>
              {isSuperAdmin ? "Add Student Council Officer" : "Add account"}
            </DialogTitle>
            <DialogDescription>
              {isSuperAdmin
                ? "Create an officer account with academic details, a council position, and a system role."
                : "Create an operational account. Class Representative assignments are managed separately."}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            {isSuperAdmin ? (
              <>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="officer-student-number">Student ID *</Label>
                    <Input
                      id="officer-student-number"
                      value={studentNumber}
                      onChange={(e) => setStudentNumber(e.target.value)}
                      placeholder="Student ID"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="officer-first-name">First Name *</Label>
                    <Input
                      id="officer-first-name"
                      value={firstName}
                      onChange={(e) => setFirstName(e.target.value)}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="officer-middle-initial">
                      Middle Initial
                    </Label>
                    <Input
                      id="officer-middle-initial"
                      value={middleInitial}
                      onChange={(e) => setMiddleInitial(e.target.value)}
                      maxLength={5}
                      placeholder="Optional"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="officer-last-name">Last Name *</Label>
                    <Input
                      id="officer-last-name"
                      value={lastName}
                      onChange={(e) => setLastName(e.target.value)}
                    />
                  </div>
                  <div className="space-y-2 sm:col-span-2">
                    <Label htmlFor="officer-extension">Extension</Label>
                    <Input
                      id="officer-extension"
                      value={extension}
                      onChange={(e) => setExtension(e.target.value)}
                      placeholder="Jr., Sr., III (optional)"
                    />
                  </div>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label>Academic Year *</Label>
                    <Select
                      value={academicYearId}
                      onValueChange={(value) => {
                        setAcademicYearId(value)
                        setSectionId("")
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
                      value={sectionId}
                      onValueChange={setSectionId}
                      disabled={!academicYearId}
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
              </>
            ) : (
              <div className="space-y-2">
                <Label htmlFor="account-name">Full Name</Label>
                <Input
                  id="account-name"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  placeholder="Full name"
                />
              </div>
            )}
            <div className="space-y-2">
              <Label htmlFor="account-email">Email *</Label>
              <Input
                id="account-email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                type="email"
                placeholder="name@example.com"
              />
            </div>
            {isSuperAdmin ? (
              <>
                <div className="space-y-2">
                  <Label htmlFor="officer-organization">Organization *</Label>
                  <Input
                    id="officer-organization"
                    value={organization}
                    onChange={(event) => setOrganization(event.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label>System Role *</Label>
                  <Select
                    value={role}
                    onValueChange={(value) => setRole(value as UserRole)}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {accountRoles.map((item) => (
                        <SelectItem key={item} value={item}>
                          {roleLabel(item)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>Position *</Label>
                  <Select value={positionId} onValueChange={setPositionId}>
                    <SelectTrigger>
                      <SelectValue placeholder="Select officer position" />
                    </SelectTrigger>
                    <SelectContent>
                      {positions
                        .filter((position) => position.is_active)
                        .map((position) => (
                          <SelectItem key={position.id} value={position.id}>
                            {position.name}
                          </SelectItem>
                        ))}
                    </SelectContent>
                  </Select>
                  {positions.length === 0 && (
                    <p className="text-xs text-muted-foreground">
                      Add a position using Manage positions before creating an
                      officer account.
                    </p>
                  )}
                </div>
                <p className="text-xs text-muted-foreground">
                  The system generates a temporary password using the same
                  procedure as Class Representative accounts. Credentials are
                  emailed, and the officer must change the password after first
                  login.
                </p>
              </>
            ) : (
              <>
                <div className="space-y-2">
                  <Label htmlFor="account-password">Password *</Label>
                  <Input
                    id="account-password"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    type="password"
                    placeholder="At least 8 characters"
                  />
                </div>
                <div className="space-y-2">
                  <Label>Role</Label>
                  <Select
                    value={role}
                    onValueChange={(value) => setRole(value as UserRole)}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {accountRoles.map((item) => (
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
            <Button variant="outline" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button
              onClick={() => createMutation.mutate()}
              disabled={
                createMutation.isPending ||
                !email.trim() ||
                (isSuperAdmin
                  ? !studentNumber.trim() ||
                    !firstName.trim() ||
                    !lastName.trim() ||
                    !academicYearId ||
                    !sectionId ||
                    !positionId ||
                    !organization.trim()
                  : password.length < 8)
              }
            >
              {createMutation.isPending ? "Creating…" : "Create account"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
