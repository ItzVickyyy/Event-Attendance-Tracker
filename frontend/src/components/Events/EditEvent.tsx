import { zodResolver } from "@hookform/resolvers/zod"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import {
  CircleCheck,
  CircleDot,
  Edit,
  FilePen,
  LogIn,
  type LucideIcon,
  Repeat,
} from "lucide-react"
import { type ReactNode, useState } from "react"
import { useForm } from "react-hook-form"
import { toast } from "sonner"
import { z } from "zod"
import { type EventPublic, EventsService } from "@/client"
import {
  ModalSection,
  modalBody,
  modalFooter,
  modalHeader,
  modalShell,
} from "@/components/Common/ModalLayout"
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
import { useAcademicYear } from "@/context/AcademicYearContext"
import { errorMessage } from "@/lib/errorMessage"
import { eventRosterRelatedQueryKeys } from "@/lib/eventRosterQueryKeys"
import { cn } from "@/lib/utils"

const schema = z
  .object({
    event_name: z.string().trim().min(1, "Event name is required"),
    academic_year_id: z.string().min(1, "Academic year is required"),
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
type Mode = FormData["attendance_mode"]
type Status = FormData["status"]

const MODES: {
  value: Mode
  label: string
  description: string
  icon: LucideIcon
}[] = [
  {
    value: "time_in_only",
    label: "Time-In Only",
    description: "Attendees are scanned once, when they arrive.",
    icon: LogIn,
  },
  {
    value: "time_in_time_out",
    label: "Time-In & Time-Out",
    description: "Attendees are scanned when they arrive and when they leave.",
    icon: Repeat,
  },
]

const STATUSES: {
  value: Status
  label: string
  description: string
  icon: LucideIcon
}[] = [
  {
    value: "draft",
    label: "Draft",
    description: "Not open for scanning yet.",
    icon: FilePen,
  },
  {
    value: "open",
    label: "Open",
    description: "Scanners can take attendance.",
    icon: CircleDot,
  },
  {
    value: "closed",
    label: "Closed",
    description: "The event has ended.",
    icon: CircleCheck,
  },
]

const controlClass = "h-11"

// The time inputs keep "HH:MM"; the API may send "HH:MM:SS".
const shortTime = (value: string | null | undefined) =>
  value ? value.slice(0, 5) : ""

function Field({
  id,
  label,
  required,
  error,
  className,
  children,
}: {
  id: string
  label: string
  required?: boolean
  error?: string
  className?: string
  children: ReactNode
}) {
  return (
    <div className={cn("grid content-start gap-2", className)}>
      <label htmlFor={id} className="text-sm font-medium">
        {label}
        {required ? (
          <span className="text-destructive" aria-hidden="true">
            {" "}
            *
          </span>
        ) : null}
      </label>
      {children}
      {error ? (
        <p id={`${id}-error`} className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  )
}

// A group of option cards (radio buttons), the chosen one in brand colour.
function ChoiceCards<T extends string>({
  name,
  legend,
  options,
  value,
  onChange,
  columns,
}: {
  name: string
  legend: string
  options: {
    value: T
    label: string
    description: string
    icon: LucideIcon
  }[]
  value: T
  onChange: (value: T) => void
  columns: string
}) {
  return (
    <fieldset className="min-w-0">
      <legend className="mb-2 text-sm font-medium">{legend}</legend>
      <div className={cn("grid gap-3", columns)}>
        {options.map((option) => {
          const Icon = option.icon
          const checked = value === option.value
          return (
            <label
              key={option.value}
              className={cn(
                "flex min-h-11 cursor-pointer items-start gap-3 rounded-lg border bg-background p-3 transition-colors hover:border-brand/40 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring/40",
                checked && "border-brand bg-brand/5 hover:border-brand",
              )}
            >
              <input
                type="radio"
                name={name}
                value={option.value}
                checked={checked}
                onChange={() => onChange(option.value)}
                className="sr-only"
              />
              <span
                className={cn(
                  "shrink-0 rounded-md p-2 transition-colors",
                  checked
                    ? "bg-brand text-white"
                    : "bg-muted text-muted-foreground",
                )}
              >
                <Icon className="size-4" aria-hidden="true" />
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-medium">
                  {option.label}
                </span>
                <span className="mt-0.5 block text-xs text-muted-foreground">
                  {option.description}
                </span>
              </span>
            </label>
          )
        })}
      </div>
    </fieldset>
  )
}

interface EditEventProps {
  event: EventPublic
  /** Controlled use (the row actions open it): no trigger button is drawn. */
  open?: boolean
  onOpenChange?: (open: boolean) => void
}

export function EditEvent({ event, open, onOpenChange }: EditEventProps) {
  const queryClient = useQueryClient()
  const { academicYears, activeAcademicYear } = useAcademicYear()
  const [ownOpen, setOwnOpen] = useState(false)
  const isOpen = open ?? ownOpen

  const valuesFrom = (source: EventPublic): FormData => ({
    event_name: source.event_name,
    academic_year_id: source.academic_year_id ?? activeAcademicYear?.id ?? "",
    event_date: source.event_date,
    start_time: shortTime(source.start_time),
    end_time: shortTime(source.end_time),
    attendance_mode: source.attendance_mode ?? "time_in_only",
    status: (source.status as Status | null | undefined) || "draft",
  })

  const form = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: valuesFrom(event),
  })
  const errors = form.formState.errors

  const setOpen = (next: boolean) => {
    // Start from the saved event each time the dialog opens.
    if (next) form.reset(valuesFrom(event))
    if (open === undefined) setOwnOpen(next)
    onOpenChange?.(next)
  }

  const mutation = useMutation({
    meta: { skipGlobalInvalidation: true },
    mutationFn: (data: FormData) =>
      EventsService.updateEvent({
        path: { event_id: event.id },
        body: {
          event_name: data.event_name,
          academic_year_id: data.academic_year_id,
          event_date: data.event_date,
          start_time: data.start_time || undefined,
          end_time: data.end_time || undefined,
          attendance_mode: data.attendance_mode,
          status: data.status,
        },
        throwOnError: true,
      }),
    onSuccess: async () => {
      toast.success("Event updated successfully")
      setOpen(false)
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["events"] }),
        ...eventRosterRelatedQueryKeys(event.id).map((queryKey) =>
          queryClient.invalidateQueries({ queryKey }),
        ),
      ])
    },
    onError: (error) => {
      toast.error(errorMessage(error, "Failed to update event"))
    },
  })

  return (
    <Dialog open={isOpen} onOpenChange={setOpen}>
      {open === undefined ? (
        <DialogTrigger asChild>
          <Button
            variant="outline"
            size="icon-lg"
            aria-label={`Edit ${event.event_name}`}
          >
            <Edit className="h-4 w-4" />
          </Button>
        </DialogTrigger>
      ) : null}
      <DialogContent className={`${modalShell} sm:max-w-2xl sm:p-0`}>
        <DialogHeader className={modalHeader}>
          <DialogTitle className="text-xl">Edit Event</DialogTitle>
          <DialogDescription>
            Update the event's details. Fields marked * are required.
          </DialogDescription>
        </DialogHeader>
        <form
          className="flex min-h-0 flex-1 flex-col"
          onSubmit={form.handleSubmit((data) => mutation.mutate(data))}
          noValidate
        >
          <div className={`${modalBody} flex flex-col gap-6`}>
            <ModalSection title="Event details" className="sm:grid-cols-2">
              <Field
                id="event_name"
                label="Event Name"
                required
                error={errors.event_name?.message}
                className="sm:col-span-2"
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
              <Field
                id="academic_year_id"
                label="Academic Year"
                required
                error={errors.academic_year_id?.message}
              >
                <Select
                  value={form.watch("academic_year_id")}
                  onValueChange={(value) =>
                    form.setValue("academic_year_id", value, {
                      shouldValidate: true,
                      shouldDirty: true,
                    })
                  }
                >
                  <SelectTrigger
                    id="academic_year_id"
                    className="w-full data-[size=default]:h-11"
                    aria-invalid={Boolean(errors.academic_year_id)}
                  >
                    <SelectValue placeholder="Select academic year" />
                  </SelectTrigger>
                  <SelectContent>
                    {academicYears.map((year) => (
                      <SelectItem key={year.id} value={year.id}>
                        {year.label}
                        {year.is_current ? " (Current)" : ""}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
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
                  {...form.register("event_date")}
                />
              </Field>
            </ModalSection>

            <ModalSection title="Time" className="sm:grid-cols-2">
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
              Save Changes
            </LoadingButton>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

export default EditEvent
