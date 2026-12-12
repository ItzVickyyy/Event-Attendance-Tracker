import { zodResolver } from "@hookform/resolvers/zod"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useEffect } from "react"
import { useForm } from "react-hook-form"
import { toast } from "sonner"
import * as z from "zod"
import type { AttendancePublic, AttendanceStatus } from "@/client"
import { AttendanceCorrectionsService } from "@/client"
import { attendanceLabel } from "@/components/Attendance/attendanceLabel"
import {
  ModalSection,
  modalBody,
  modalFooter,
  modalHeader,
  modalShell,
} from "@/components/Common/ModalLayout"
import { statusTone } from "@/components/Common/statusStyles"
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
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form"
import { Input } from "@/components/ui/input"
import { LoadingButton } from "@/components/ui/loading-button"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { formatClock } from "@/lib/dateFormat"

// Same plain words as the Records tables; the values are the API's.
const STATUS_CHOICES = [
  "present",
  "time_in_only",
  "completed",
  "incomplete",
] as const

const correctionSchema = z
  .object({
    attendance_id: z.string(),
    reason: z.string().trim().min(1, "Reason is required").max(500),
    new_time_in: z.string().nullable().optional(),
    new_time_out: z.string().nullable().optional(),
    new_status: z.string().nullable().optional(),
  })
  .refine(
    (v) =>
      !v.new_time_in ||
      !v.new_time_out ||
      new Date(v.new_time_out) >= new Date(v.new_time_in),
    { path: ["new_time_out"], message: "Time-Out must be after Time-In" },
  )

type CorrectionFormValues = z.infer<typeof correctionSchema>

// A stored timestamp as the value of a datetime-local input (browser time,
// to the minute). The input cannot show a UTC string like "...Z".
const toInput = (value?: string | null) => {
  if (!value) return ""
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return ""
  const pad = (n: number) => String(n).padStart(2, "0")
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

// Back to a timestamp. An untouched field keeps the stored value, so saving a
// correction to the status alone does not shave the seconds off the times.
const fromInput = (value?: string | null, original?: string | null) => {
  if (!value) return null
  if (original && value === toInput(original)) return original
  return new Date(value).toISOString()
}

/** Who and what the record is, shown at the top so the admin sees what they correct. */
export type CorrectionRecord = {
  name: string
  subLabel?: string | null
  section?: string | null
  event?: string | null
}

interface AttendanceCorrectionDialogProps {
  attendance: Pick<AttendancePublic, "id" | "time_in" | "time_out" | "status">
  record?: CorrectionRecord
  isOpen: boolean
  onClose: () => void
}

const fieldClass =
  "h-11 w-full rounded-md border border-input bg-background px-3 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 dark:bg-input/30"

export function AttendanceCorrectionDialog({
  attendance,
  record,
  isOpen,
  onClose,
}: AttendanceCorrectionDialogProps) {
  const queryClient = useQueryClient()

  const defaults = (): CorrectionFormValues => ({
    attendance_id: attendance.id,
    reason: "",
    new_time_in: toInput(attendance.time_in),
    new_time_out: toInput(attendance.time_out),
    new_status: attendance.status || null,
  })
  const form = useForm<CorrectionFormValues>({
    resolver: zodResolver(correctionSchema),
    defaultValues: defaults(),
  })
  // Start fresh (and with the current values) every time it opens.
  // biome-ignore lint/correctness/useExhaustiveDependencies: reset only when opened
  useEffect(() => {
    if (isOpen) form.reset(defaults())
  }, [isOpen])

  const mutation = useMutation({
    meta: { skipGlobalInvalidation: true },
    mutationFn: async (values: CorrectionFormValues) => {
      return await AttendanceCorrectionsService.correctionsCreateAttendanceCorrection(
        {
          body: {
            attendance_id: values.attendance_id,
            reason: values.reason,
            old_time_in: attendance.time_in || null,
            new_time_in: fromInput(values.new_time_in, attendance.time_in),
            old_time_out: attendance.time_out || null,
            new_time_out: fromInput(values.new_time_out, attendance.time_out),
            old_status: (attendance.status as AttendanceStatus) || null,
            new_status: (values.new_status as AttendanceStatus) || null,
          },
        },
      )
    },
    onSuccess: async () => {
      toast.success("Attendance record corrected successfully")
      onClose()
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["attendance"] }),
        queryClient.invalidateQueries({ queryKey: ["eventAttendance"] }),
        queryClient.invalidateQueries({ queryKey: ["records-attendance"] }),
        queryClient.invalidateQueries({ queryKey: ["eventRoster"] }),
        queryClient.invalidateQueries({
          queryKey: ["studentAttendanceHistory"],
        }),
        queryClient.invalidateQueries({ queryKey: ["attendance-corrections"] }),
      ])
    },
    onError: (error: any) => {
      toast.error(error.message || "Failed to correct attendance record")
    },
  })

  const onSubmit = (values: CorrectionFormValues) => {
    mutation.mutate(values)
  }

  const current = (value?: string | null) => (
    <p className="text-xs text-muted-foreground">
      Now: {formatClock(value) || "—"}
    </p>
  )
  const details = [record?.subLabel, record?.section, record?.event].filter(
    Boolean,
  )

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className={`${modalShell} sm:max-w-xl sm:p-0`}>
        <DialogHeader className={modalHeader}>
          <DialogTitle className="text-xl">Correct Attendance</DialogTitle>
          <DialogDescription>
            Update the time-in, time-out, or status for this attendance record.
          </DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form
            onSubmit={form.handleSubmit(onSubmit)}
            className="flex min-h-0 flex-1 flex-col"
          >
            <div className={`${modalBody} space-y-6`}>
              {record ? (
                <div className="flex items-start justify-between gap-3 rounded-lg border bg-muted/40 p-4">
                  <div className="min-w-0">
                    <p className="font-semibold">{record.name}</p>
                    {details.length ? (
                      <p className="text-sm text-muted-foreground">
                        {details.join(" · ")}
                      </p>
                    ) : null}
                  </div>
                  {attendance.status ? (
                    <Badge
                      variant="outline"
                      className={statusTone(String(attendance.status))}
                    >
                      {attendanceLabel(String(attendance.status))}
                    </Badge>
                  ) : null}
                </div>
              ) : null}
              <ModalSection title="Why is it being corrected?">
                <FormField
                  control={form.control}
                  name="reason"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Reason for Correction</FormLabel>
                      <FormControl>
                        <textarea
                          rows={3}
                          maxLength={500}
                          placeholder="e.g., Student arrived late due to traffic"
                          className={`${fieldClass} h-auto resize-none py-2`}
                          {...field}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </ModalSection>
              <ModalSection title="New values" className="sm:grid-cols-2">
                <FormField
                  control={form.control}
                  name="new_time_in"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>New Time-In</FormLabel>
                      <FormControl>
                        <Input
                          type="datetime-local"
                          className="h-11"
                          {...field}
                          value={field.value ?? ""}
                        />
                      </FormControl>
                      {current(attendance.time_in)}
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="new_time_out"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>New Time-Out</FormLabel>
                      <FormControl>
                        <Input
                          type="datetime-local"
                          className="h-11"
                          {...field}
                          value={field.value ?? ""}
                        />
                      </FormControl>
                      {current(attendance.time_out)}
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="new_status"
                  render={({ field }) => (
                    <FormItem className="sm:col-span-2">
                      <FormLabel>New Status</FormLabel>
                      <Select
                        onValueChange={field.onChange}
                        value={field.value ?? ""}
                      >
                        <FormControl>
                          <SelectTrigger className="h-11 w-full">
                            <SelectValue placeholder="Select status" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {STATUS_CHOICES.map((value) => (
                            <SelectItem key={value} value={value}>
                              {attendanceLabel(value)}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </ModalSection>
            </div>
            <DialogFooter className={modalFooter}>
              <Button
                type="button"
                variant="outline"
                className="min-h-11"
                onClick={onClose}
              >
                Cancel
              </Button>
              <LoadingButton
                type="submit"
                className="min-h-11"
                loading={mutation.isPending}
              >
                Save Correction
              </LoadingButton>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  )
}
