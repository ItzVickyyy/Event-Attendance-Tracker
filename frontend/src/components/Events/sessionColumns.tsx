import type { ColumnDef } from "@tanstack/react-table"
import { Lock, Play } from "lucide-react"
import { RowActions } from "@/components/Common/RowActions"
import { badgeTone } from "@/components/Common/statusStyles"
import { Badge } from "@/components/ui/badge"
import type {
  AttendanceSession,
  AttendanceSessionType,
} from "@/data/attendanceSessions"
import { formatDate, formatTime } from "./eventFormat"

export const SESSION_TYPES: { value: AttendanceSessionType; label: string }[] =
  [
    { value: "TIME_IN", label: "Time-In" },
    { value: "TIME_OUT", label: "Time-Out" },
    { value: "CUSTOM", label: "Custom" },
  ]

const typeLabel = (type: AttendanceSessionType) =>
  SESSION_TYPES.find((item) => item.value === type)?.label ?? type

// The time a later session activates by itself, if it has one.
export const opensAt = (session: AttendanceSession) =>
  session.display_order > 0 ? formatTime(session.start_time) : null

// Plain words for the session's state. Only one session per event is Active:
// the one scanners use.
export function sessionState(session: AttendanceSession) {
  if (session.is_active) return { label: "Active", tone: badgeTone.green }
  if (session.status === "CLOSED")
    return { label: "Closed", tone: badgeTone.grey }
  if (session.status === "CANCELLED")
    return { label: "Cancelled", tone: badgeTone.grey }
  return { label: "Scheduled", tone: badgeTone.blue }
}

export type SessionHandlers = {
  onActivate: (session: AttendanceSession) => void
  onClose: (session: AttendanceSession) => void
  /** Disables the buttons while a change is being saved. */
  busy: boolean
}

export function sessionColumns({
  onActivate,
  onClose,
  busy,
}: SessionHandlers): ColumnDef<AttendanceSession>[] {
  return [
    {
      accessorKey: "name",
      header: "Session",
      cell: ({ row }) => (
        <span className="font-medium">{row.original.name}</span>
      ),
    },
    {
      accessorKey: "session_date",
      header: "Date",
      cell: ({ row }) => formatDate(row.original.session_date),
    },
    {
      id: "session_type",
      header: "Type",
      accessorFn: (row) => typeLabel(row.session_type),
      cell: ({ row }) => typeLabel(row.original.session_type),
    },
    {
      id: "opens_at",
      header: "Opens At",
      accessorFn: (row) =>
        row.display_order > 0 ? (row.start_time ?? "") : "",
      cell: ({ row }) => opensAt(row.original) ?? "—",
    },
    {
      id: "late_cutoff",
      header: "Late After",
      accessorFn: (row) => row.late_cutoff ?? "",
      cell: ({ row }) => formatTime(row.original.late_cutoff) ?? "—",
    },
    {
      id: "state",
      header: "Status",
      accessorFn: (row) => sessionState(row).label,
      cell: ({ row }) => {
        const state = sessionState(row.original)
        return (
          <Badge variant="outline" className={state.tone}>
            {state.label}
          </Badge>
        )
      },
    },
    {
      id: "actions",
      header: "Actions",
      cell: ({ row }) => {
        const session = row.original
        const canActivate =
          !session.is_active &&
          session.status !== "CLOSED" &&
          session.status !== "CANCELLED"
        const canClose = session.status === "OPEN"
        if (!canActivate && !canClose) return <span aria-hidden="true">—</span>
        return (
          <RowActions
            name={session.name}
            actions={[
              ...(canActivate
                ? [
                    {
                      label: "Activate",
                      title: "Activate session",
                      variant: "tintGreen" as const,
                      icon: <Play aria-hidden="true" />,
                      disabled: busy,
                      onSelect: () => onActivate(session),
                    },
                  ]
                : []),
              ...(canClose
                ? [
                    {
                      label: "Close",
                      title: "Close session",
                      variant: "tintAmber" as const,
                      icon: <Lock aria-hidden="true" />,
                      disabled: busy,
                      onSelect: () => onClose(session),
                    },
                  ]
                : []),
            ]}
          />
        )
      },
    },
  ]
}
