import { zodResolver } from "@hookform/resolvers/zod"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { Plus } from "lucide-react"
import { useState } from "react"
import { useForm } from "react-hook-form"
import { toast } from "sonner"
import { z } from "zod"

import {
  ModalSection,
  modalBody,
  modalFooter,
  modalHeader,
  modalShell,
} from "@/components/Common/ModalLayout"
import { controlClass, Field } from "@/components/Events/EventFormParts"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { LoadingButton } from "@/components/ui/loading-button"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { createAttendanceSession } from "@/data/attendanceSessions"
import { errorMessage } from "@/lib/errorMessage"
import { eventSessionRelatedQueryKeys } from "@/lib/eventRosterQueryKeys"
import { SESSION_TYPES } from "./sessionColumns"

const schema = z.object({
  name: z.string().trim().min(1, "Session name is required"),
  session_date: z.string().min(1, "Session date is required"),
  session_type: z.enum(["TIME_IN", "TIME_OUT", "CUSTOM"]),
  start_time: z.string().optional().or(z.literal("")),
  late_cutoff: z.string().optional().or(z.literal("")),
})

type FormData = z.infer<typeof schema>

export function AddSession({
  eventId,
  eventDate,
  nextOrder,
  compact = false,
}: {
  eventId: string
  /** The new session starts on the event's own date. */
  eventDate: string
  nextOrder: number
  /** A smaller button, for the card on the event page. */
  compact?: boolean
}) {
  const queryClient = useQueryClient()
  const [open, setOpen] = useState(false)
  const emptyValues = (): FormData => ({
    name: "",
    session_date: eventDate,
    session_type: "TIME_IN",
    start_time: "",
    late_cutoff: "",
  })
  const form = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: emptyValues(),
  })
  const errors = form.formState.errors

  const changeOpen = (next: boolean) => {
    // Every visit starts with an empty form.
    if (next) form.reset(emptyValues())
    setOpen(next)
  }

  const mutation = useMutation({
    meta: { skipGlobalInvalidation: true },
    mutationFn: (data: FormData) =>
      createAttendanceSession({
        event_id: eventId,
        session_date: data.session_date,
        name: data.name,
        session_type: data.session_type,
        start_time: data.start_time || null,
        end_time: null,
        late_cutoff: data.late_cutoff || null,
        status: "SCHEDULED",
        display_order: nextOrder,
        is_active: false,
      }),
    onSuccess: async () => {
      toast.success("Attendance session created")
      changeOpen(false)
      await Promise.all(
        eventSessionRelatedQueryKeys(eventId).map((queryKey) =>
          queryClient.invalidateQueries({ queryKey }),
        ),
      )
    },
    onError: (error) => {
      toast.error(errorMessage(error, "Failed to create session"))
    },
  })

  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogTrigger asChild>
        <Button
          variant={compact ? "default" : "cta"}
          size={compact ? "sm" : "cta"}
        >
          <Plus />
          Add Session
        </Button>
      </DialogTrigger>
      <DialogContent className={`${modalShell} sm:max-w-xl sm:p-0`}>
        <DialogHeader className={modalHeader}>
          <DialogTitle className="text-xl">Add Attendance Session</DialogTitle>
          <DialogDescription>
            A session is one scanning round, such as the morning Time-In. Fields
            marked * are required.
          </DialogDescription>
        </DialogHeader>
        <form
          className="flex min-h-0 flex-1 flex-col"
          onSubmit={form.handleSubmit((data) => mutation.mutate(data))}
          noValidate
        >
          <div className={`${modalBody} flex flex-col gap-6`}>
            <ModalSection title="Session details">
              <Field
                id="session_name"
                label="Session Name"
                required
                error={errors.name?.message}
              >
                <Input
                  id="session_name"
                  placeholder="e.g. Morning Time-In"
                  maxLength={255}
                  className={controlClass}
                  aria-invalid={Boolean(errors.name)}
                  aria-describedby={
                    errors.name ? "session_name-error" : undefined
                  }
                  {...form.register("name")}
                />
              </Field>
              <Field id="session_type" label="Session Type">
                <Select
                  value={form.watch("session_type")}
                  onValueChange={(value) =>
                    form.setValue(
                      "session_type",
                      value as FormData["session_type"],
                      { shouldDirty: true },
                    )
                  }
                >
                  <SelectTrigger
                    id="session_type"
                    className="w-full data-[size=default]:h-11"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {SESSION_TYPES.map((type) => (
                      <SelectItem key={type.value} value={type.value}>
                        {type.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
            </ModalSection>

            <ModalSection title="Schedule" className="sm:grid-cols-2">
              <Field
                id="session_date"
                label="Session Date"
                required
                error={errors.session_date?.message}
              >
                <Input
                  id="session_date"
                  type="date"
                  className={controlClass}
                  aria-invalid={Boolean(errors.session_date)}
                  aria-describedby={
                    errors.session_date ? "session_date-error" : undefined
                  }
                  {...form.register("session_date")}
                />
              </Field>
              <Field id="opens_at" label="Opens Automatically At">
                <Input
                  id="opens_at"
                  type="time"
                  className={controlClass}
                  aria-describedby="opens_at-hint"
                  {...form.register("start_time")}
                />
                <p id="opens_at-hint" className="text-xs text-muted-foreground">
                  Leave empty to activate it yourself.
                </p>
              </Field>
              <Field id="late_cutoff" label="Late After">
                <Input
                  id="late_cutoff"
                  type="time"
                  className={controlClass}
                  aria-describedby="late_cutoff-hint"
                  {...form.register("late_cutoff")}
                />
                <p
                  id="late_cutoff-hint"
                  className="text-xs text-muted-foreground"
                >
                  Scans after this time are marked late. Leave empty for no
                  cutoff.
                </p>
              </Field>
            </ModalSection>
          </div>
          <DialogFooter className={modalFooter}>
            <DialogClose asChild>
              <Button type="button" variant="outline" className="min-h-11">
                Cancel
              </Button>
            </DialogClose>
            <LoadingButton
              loading={mutation.isPending}
              type="submit"
              className="min-h-11"
            >
              Create Session
            </LoadingButton>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

export default AddSession
