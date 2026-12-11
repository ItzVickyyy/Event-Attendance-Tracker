import { zodResolver } from "@hookform/resolvers/zod"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { format } from "date-fns"
import { Plus } from "lucide-react"
import { type ReactNode, useState } from "react"
import { useForm } from "react-hook-form"
import { toast } from "sonner"
import { z } from "zod"

import { EventsService } from "@/client"
import {
  ModalSection,
  modalBody,
  modalFooter,
  modalHeader,
  modalShell,
} from "@/components/Common/ModalLayout"
import {
  ChoiceCards,
  controlClass,
  Field,
  MODES,
  STATUSES,
} from "@/components/Events/EventFormParts"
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
import { errorMessage } from "@/lib/errorMessage"

const schema = z
  .object({
    event_name: z.string().trim().min(1, "Event name is required"),
    event_date: z.string().min(1, "Event date is required"),
    start_time: z.string().optional().or(z.literal("")),
    end_time: z.string().optional().or(z.literal("")),
    attendance_mode: z.enum(["time_in_only", "time_in_time_out"]),
    status: z.enum(["draft", "open", "closed"]),
  })
  // "HH:MM" text compares in time order.
  .refine(
    (data) =>
      !data.start_time || !data.end_time || data.end_time > data.start_time,
    { path: ["end_time"], message: "End time must be after the start time" },
  )

type FormData = z.infer<typeof schema>

// Today, on this computer's calendar, as the date input expects it.
const today = () => format(new Date(), "yyyy-MM-dd")

const emptyValues = (): FormData => ({
  event_name: "",
  event_date: today(),
  start_time: "",
  end_time: "",
  attendance_mode: "time_in_only",
  status: "draft",
})

// `trigger` replaces the top-right button, e.g. in an empty list.
export function AddEvent({ trigger }: { trigger?: ReactNode }) {
  const queryClient = useQueryClient()
  const [open, setOpen] = useState(false)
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
      EventsService.createEvent({
        body: {
          event_name: data.event_name,
          event_date: data.event_date,
          start_time: data.start_time || undefined,
          end_time: data.end_time || undefined,
          attendance_mode: data.attendance_mode,
          status: data.status,
        },
        throwOnError: true,
      }),
    onSuccess: async () => {
      toast.success("Event created successfully")
      changeOpen(false)
      await queryClient.invalidateQueries({ queryKey: ["events"] })
    },
    onError: (error) => {
      toast.error(errorMessage(error, "Failed to create event"))
    },
  })

  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogTrigger asChild>
        {trigger ?? (
          <Button variant="cta" size="cta">
            <Plus />
            Add Event
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className={`${modalShell} sm:max-w-2xl sm:p-0`}>
        <DialogHeader className={modalHeader}>
          <DialogTitle className="text-xl">Create New Event</DialogTitle>
          <DialogDescription>
            Set up an event for attendance. Fields marked * are required.
          </DialogDescription>
        </DialogHeader>
        <form
          className="flex min-h-0 flex-1 flex-col"
          onSubmit={form.handleSubmit((data) => mutation.mutate(data))}
          noValidate
        >
          <div className={`${modalBody} flex flex-col gap-6`}>
            <ModalSection title="Event details">
              <Field
                id="event_name"
                label="Event Name"
                required
                error={errors.event_name?.message}
              >
                <Input
                  id="event_name"
                  placeholder="Enter event name"
                  maxLength={255}
                  className={controlClass}
                  aria-invalid={Boolean(errors.event_name)}
                  aria-describedby={
                    errors.event_name ? "event_name-error" : undefined
                  }
                  {...form.register("event_name")}
                />
              </Field>
            </ModalSection>

            <ModalSection title="Schedule" className="sm:grid-cols-3">
              <Field
                id="event_date"
                label="Event Date"
                required
                error={errors.event_date?.message}
              >
                <Input
                  id="event_date"
                  type="date"
                  className={controlClass}
                  aria-invalid={Boolean(errors.event_date)}
                  aria-describedby={
                    errors.event_date ? "event_date-error" : undefined
                  }
                  {...form.register("event_date")}
                />
              </Field>
              <Field id="start_time" label="Start Time">
                <Input
                  id="start_time"
                  type="time"
                  className={controlClass}
                  {...form.register("start_time", {
                    // Re-check the end time when the start moves.
                    onChange: () => {
                      if (form.getValues("end_time"))
                        void form.trigger("end_time")
                    },
                  })}
                />
              </Field>
              <Field
                id="end_time"
                label="End Time"
                error={errors.end_time?.message}
              >
                <Input
                  id="end_time"
                  type="time"
                  className={controlClass}
                  aria-invalid={Boolean(errors.end_time)}
                  aria-describedby={
                    errors.end_time ? "end_time-error" : undefined
                  }
                  {...form.register("end_time")}
                />
              </Field>
            </ModalSection>

            <ModalSection title="Attendance">
              <ChoiceCards
                name="attendance_mode"
                legend="Attendance Mode"
                options={MODES}
                value={form.watch("attendance_mode")}
                onChange={(value) =>
                  form.setValue("attendance_mode", value, {
                    shouldDirty: true,
                  })
                }
                columns="sm:grid-cols-2"
              />
              <ChoiceCards
                name="status"
                legend="Status"
                options={STATUSES}
                value={form.watch("status")}
                onChange={(value) =>
                  form.setValue("status", value, { shouldDirty: true })
                }
                columns="sm:grid-cols-3"
              />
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
              Create Event
            </LoadingButton>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

export default AddEvent
