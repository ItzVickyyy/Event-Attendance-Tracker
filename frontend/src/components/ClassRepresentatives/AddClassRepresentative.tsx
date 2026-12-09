import { useQuery, useQueryClient } from "@tanstack/react-query"
import { Plus } from "lucide-react"
import { useState } from "react"
import { toast } from "sonner"
import { AcademicRegistryService, ClassRepresentativesService } from "@/client"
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

export function AddClassRepresentative() {
  const client = useQueryClient()
  const [open, setOpen] = useState(false)
  const [form, setForm] = useState({
    email: "",
    first_name: "",
    middle_initial: "",
    last_name: "",
    extension: "",
    academic_year_id: "",
    section_id: "",
  })
  const years = useQuery({
    queryKey: ["academic-years-admin"],
    queryFn: async () =>
      (await AcademicRegistryService.registryReadAcademicYears()).data,
  })
  const sections = useQuery({
    queryKey: ["sections-admin-reps", form.academic_year_id],
    queryFn: async () =>
      (
        await AcademicRegistryService.registryReadSections({
          query: { academic_year_id: form.academic_year_id },
        })
      ).data,
    enabled: Boolean(form.academic_year_id),
  })
  const create = async () => {
    try {
      await ClassRepresentativesService.representativesCreateClassRepresentative(
        { body: form },
      )
      toast.success("Class Representative account created")
      setOpen(false)
      setForm({
        email: "",
        first_name: "",
        middle_initial: "",
        last_name: "",
        extension: "",
        academic_year_id: "",
        section_id: "",
      })
      await client.invalidateQueries({ queryKey: ["class-representatives"] })
    } catch (error) {
      toast.error(errorMessage(error, "Unable to create Class Representative"))
    }
  }
  return (
    <>
      <Button variant="cta" size="cta" onClick={() => setOpen(true)}>
        <Plus />
        Create Class Representative
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Create Class Representative</DialogTitle>
            <DialogDescription>
              Create a login account and assign it to one section for the
              selected academic year. The representative must change the
              temporary password on first login.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-5">
            <div className="grid gap-3 rounded-lg border p-4 sm:grid-cols-2">
              {(
                [
                  ["first_name", "First Name"],
                  ["middle_initial", "Middle Initial"],
                  ["last_name", "Last Name"],
                  ["extension", "Extension"],
                  ["email", "Email"],
                ] as const
              ).map(([field, label]) => (
                <div className="space-y-2" key={field}>
                  <Label htmlFor={field}>
                    {label}
                    {["first_name", "last_name", "email"].includes(field)
                      ? " *"
                      : ""}
                  </Label>
                  <Input
                    id={field}
                    value={form[field]}
                    required={["first_name", "last_name", "email"].includes(
                      field,
                    )}
                    onChange={(event) =>
                      setForm({ ...form, [field]: event.target.value })
                    }
                  />
                </div>
              ))}
            </div>
            <div className="grid gap-3 rounded-lg border p-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>Academic Year *</Label>
                <Select
                  value={form.academic_year_id}
                  onValueChange={(value) =>
                    setForm({
                      ...form,
                      academic_year_id: value,
                      section_id: "",
                    })
                  }
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select academic year" />
                  </SelectTrigger>
                  <SelectContent>
                    {(years.data?.data ?? []).map((year: any) => (
                      <SelectItem key={year.id} value={year.id}>
                        {year.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Section *</Label>
                <Select
                  value={form.section_id}
                  onValueChange={(value) =>
                    setForm({ ...form, section_id: value })
                  }
                  disabled={!form.academic_year_id}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select section" />
                  </SelectTrigger>
                  <SelectContent>
                    {(sections.data?.data ?? []).map((section: any) => (
                      <SelectItem key={section.id} value={section.id}>
                        {section.program_code} {section.section_name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <p className="rounded-md bg-muted/50 p-3 text-xs text-muted-foreground sm:col-span-2">
                The system generates a temporary password. The account must
                change it after first login. If email delivery is enabled, the
                credentials are sent automatically.
              </p>
            </div>
          </div>
          {(years.isError || sections.isError) && (
            <div className="flex items-center justify-between gap-3 text-sm text-destructive">
              Unable to load years or sections.
              <Button
                variant="outline"
                onClick={() => {
                  void years.refetch()
                  if (form.academic_year_id) void sections.refetch()
                }}
              >
                Retry
              </Button>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button
              onClick={() => void create()}
              disabled={
                !form.first_name.trim() ||
                !form.last_name.trim() ||
                !form.email.trim() ||
                !form.academic_year_id ||
                !form.section_id
              }
            >
              Create account
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
