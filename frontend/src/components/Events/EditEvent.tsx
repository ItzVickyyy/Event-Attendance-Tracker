import { zodResolver } from "@hookform/resolvers/zod"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { Edit } from "lucide-react"
import { useForm } from "react-hook-form"
import { toast } from "sonner"
import { z } from "zod"
import { type EventPublic, EventsService } from "@/client"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogClose,
  DialogContent,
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
import { eventRosterRelatedQueryKeys } from "@/lib/eventRosterQueryKeys"

const schema = z.object({
  event_name: z.string().min(1, "Event name is required"),
  academic_year_id: z.string().min(1, "Academic year is required"),
  event_date: z.string().min(1, "Event date is required"),
  start_time: z.string().optional().or(z.literal("")),
  end_time: z.string().optional().or(z.literal("")),
  attendance_mode: z.enum(["time_in_only", "time_in_time_out"]).optional(),
  status: z.enum(["draft", "open", "closed"]).optional(),
})

type FormData = z.infer<typeof schema>

interface EditEventProps {
  event: EventPublic
  /** Controlled use (the row actions open it): no trigger button is drawn. */
  open?: boolean
  onOpenChange?: (open: boolean) => void
}

export function EditEvent({ event, open, onOpenChange }: EditEventProps) {
  const queryClient = useQueryClient()
  const { academicYears, activeAcademicYear } = useAcademicYear()
  const form = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: {
      event_name: event.event_name,
      academic_year_id: event.academic_year_id ?? activeAcademicYear?.id ?? "",
      event_date: event.event_date,
      start_time: event.start_time || undefined,
      end_time: event.end_time || undefined,
      attendance_mode: event.attendance_mode,
      status: event.status || "draft",
    },
  })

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
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["events"] }),
        ...eventRosterRelatedQueryKeys(event.id).map((queryKey) =>
          queryClient.invalidateQueries({ queryKey }),
        ),
      ])
    },
    onError: (error) => {
      toast.error(error.message || "Failed to update event")
    },
  })

  const onSubmit = (data: FormData) => {
    mutation.mutate(data)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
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
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-[600px]">
        <form onSubmit={form.handleSubmit(onSubmit)}>
          <DialogHeader>
            <DialogTitle>Edit Event</DialogTitle>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="grid gap-2">
              <label htmlFor="event_name" className="text-sm font-medium">
                Event Name
              </label>
              <Input
                id="event_name"
                placeholder="Enter event name"
                {...form.register("event_name")}
              />
            </div>
            <div className="grid gap-2">
              <label htmlFor="academic_year_id" className="text-sm font-medium">
                Academic Year
              </label>
              <Select
                value={form.watch("academic_year_id")}
                onValueChange={(value) =>
                  form.setValue("academic_year_id", value, {
                    shouldValidate: true,
                  })
                }
              >
                <SelectTrigger id="academic_year_id">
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
            </div>
            <div className="grid gap-2">
              <label htmlFor="event_date" className="text-sm font-medium">
                Event Date
              </label>
              <Input
                id="event_date"
                type="date"
                {...form.register("event_date")}
              />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="grid gap-2">
                <label htmlFor="start_time" className="text-sm font-medium">
                  Start Time
                </label>
                <Input
                  id="start_time"
                  type="time"
                  {...form.register("start_time")}
                />
              </div>
              <div className="grid gap-2">
                <label htmlFor="end_time" className="text-sm font-medium">
                  End Time
                </label>
                <Input
                  id="end_time"
                  type="time"
                  {...form.register("end_time")}
                />
              </div>
            </div>
            <div className="grid gap-2">
              <label htmlFor="attendance_mode" className="text-sm font-medium">
                Attendance Mode
              </label>
              <Select
                value={form.watch("attendance_mode")}
                onValueChange={(value: "time_in_only" | "time_in_time_out") =>
                  form.setValue("attendance_mode", value)
                }
              >
                <SelectTrigger id="attendance_mode">
                  <SelectValue placeholder="Select mode" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="time_in_only">Time-In Only</SelectItem>
                  <SelectItem value="time_in_time_out">
                    Time-In & Time-Out
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-2">
              <label htmlFor="status" className="text-sm font-medium">
                Status
              </label>
              <Select
                value={form.watch("status")}
                onValueChange={(value: "draft" | "open" | "closed") =>
                  form.setValue("status", value)
                }
              >
                <SelectTrigger id="status">
                  <SelectValue placeholder="Select status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="draft">Draft</SelectItem>
                  <SelectItem value="open">Open</SelectItem>
                  <SelectItem value="closed">Closed</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="flex justify-end gap-2 pt-4">
              <DialogClose asChild>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() =>
                    form.reset({
                      event_name: event.event_name,
                      academic_year_id:
                        event.academic_year_id ?? activeAcademicYear?.id ?? "",
                      event_date: event.event_date,
                      start_time: event.start_time || undefined,
                      end_time: event.end_time || undefined,
                      attendance_mode: event.attendance_mode,
                      status: event.status || "draft",
                    })
                  }
                >
                  Cancel
                </Button>
              </DialogClose>
              <LoadingButton loading={mutation.isPending} type="submit">
                Save Changes
              </LoadingButton>
            </div>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}

export default EditEvent
