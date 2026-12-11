import type { ColumnDef } from "@tanstack/react-table"
import { format } from "date-fns"
import {
  Calendar,
  Clock,
  Edit,
  IdCard,
  Keyboard,
  type LucideIcon,
  Nfc,
  QrCode,
} from "lucide-react"
import { useState } from "react"
import type { AttendancePublic } from "@/client"
import { badgeTone, statusTone } from "@/components/Common/statusStyles"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import type { SessionRosterEntry } from "@/data/attendanceSessions"
import useAuth from "@/hooks/useAuth"
import { AttendanceCorrectionDialog } from "./CorrectionDialog"

// One table for Records > Attendee and Events > Live Roster. Both pages turn
// their own data into AttendeeRow and use the same columns; only Records shows
// the Event column.
export type AttendeeRow = {
  id: string
  name: string
  studentNumber?: string | null
  // Grey line under the name: the student number, or "Walk-in".
  subLabel: string
  email?: string | null
  section?: string | null
  event?: string | null
  registration?: string | null
  // "Absent" when a registered attendee has no attendance record.
  status: string
  attended: boolean
  isLate: boolean
  timeIn?: string | null
  timeOut?: string | null
  method?: string | null
  credentialReady?: boolean
  scannedBy?: string | null
  recorded?: string | null
  // The record the Correct action edits; none for an absent attendee.
  correction?: { id: string; status?: string | null } | null
}

export const rowFromAttendance = (row: AttendancePublic): AttendeeRow => ({
  id: row.id,
  name: row.person_name || "Unknown attendee",
  studentNumber: row.student_number,
  subLabel: row.student_number || "—",
  email: row.email,
  section: row.section,
  event: row.event_name,
  registration: row.registration_status,
  status: row.status ? String(row.status) : "",
  attended: true,
  isLate: Boolean(row.is_late),
  timeIn: row.time_in,
  timeOut: row.time_out,
  method: row.scan_method ? String(row.scan_method) : null,
  scannedBy: row.scanned_by_name || (row.scanned_by ? "Unknown scanner" : null),
  recorded: row.created_at,
  correction: row,
})

export const rowFromRoster = (entry: SessionRosterEntry): AttendeeRow => ({
  id: entry.attendee_id,
  name: entry.person_name,
  studentNumber: entry.student_number,
  subLabel: entry.student_number ?? "Walk-in",
  email: entry.email,
  section: entry.section,
  registration: entry.registration_status,
  status: entry.attendance_status ?? "Absent",
  attended: Boolean(entry.attendance_status),
  isLate: Boolean(entry.is_late),
  timeIn: entry.time_in,
  timeOut: entry.time_out,
  method: entry.scan_method,
  credentialReady: entry.credentials?.some((item) => item.is_active),
  scannedBy: entry.scanned_by_name,
  recorded: entry.recorded_at,
  correction: entry.attendance_id
    ? { id: entry.attendance_id, status: entry.attendance_status }
    : null,
})

const capitalize = (value: string) =>
  value ? value.charAt(0).toLocaleUpperCase() + value.slice(1) : value

const statusText = (value: string) => capitalize(value.replace(/_/g, " "))

const punctuality = (row: AttendeeRow) =>
  row.isLate ? "Late" : row.attended ? "On time" : "—"

const methodText = (row: AttendeeRow) =>
  row.method ?? (row.credentialReady ? "Credential ready" : "—")

const methods: Record<string, { label: string; icon: LucideIcon }> = {
  nfc: { label: "NFC card", icon: Nfc },
  qr: { label: "QR code", icon: QrCode },
  manual: { label: "Manual search", icon: Keyboard },
}

const clock = (value?: string | null) =>
  value ? format(new Date(value), "p") : ""

const Dash = () => <span className="text-muted-foreground">—</span>

function TimeCell({ value }: { value?: string | null }) {
  return value ? (
    <div className="flex items-center gap-1 whitespace-nowrap">
      <Clock className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
      <span>{clock(value)}</span>
    </div>
  ) : (
    <Dash />
  )
}

function MethodCell({ row }: { row: AttendeeRow }) {
  if (row.method) {
    const method = methods[row.method.toLowerCase()]
    const Icon = method?.icon
    return (
      <Badge variant="outline" className={badgeTone.green}>
        {Icon ? <Icon aria-hidden="true" /> : null}
        {method?.label ?? capitalize(row.method)}
      </Badge>
    )
  }
  if (row.credentialReady)
    return (
      <Badge variant="outline" className={badgeTone.teal}>
        <IdCard aria-hidden="true" />
        Credential ready
      </Badge>
    )
  return <Dash />
}

function CorrectAction({ row }: { row: AttendeeRow }) {
  const [open, setOpen] = useState(false)
  if (!row.correction) return null
  return (
    <div className="flex items-center gap-2">
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="sm"
            className="min-h-11"
            title="Correct record"
          >
            <Edit className="h-4 w-4 mr-2" />
            Correct
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent>
          <DropdownMenuItem onClick={() => setOpen(true)}>
            Correct Record
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <AttendanceCorrectionDialog
        attendance={{
          id: row.correction.id,
          time_in: row.timeIn,
          time_out: row.timeOut,
          status: row.correction.status as AttendancePublic["status"],
        }}
        isOpen={open}
        onClose={() => setOpen(false)}
      />
    </div>
  )
}

export function attendeeColumns({
  showEvent,
}: {
  showEvent: boolean
}): ColumnDef<AttendeeRow>[] {
  const columns: ColumnDef<AttendeeRow>[] = [
    {
      accessorKey: "name",
      header: "Attendee",
      cell: ({ row }) => (
        <div className="min-w-36">
          <div className="font-semibold">{row.original.name}</div>
          <div className="font-mono text-xs text-muted-foreground">
            {row.original.subLabel}
          </div>
        </div>
      ),
    },
    {
      id: "email",
      header: "Email",
      accessorFn: (row) => row.email ?? "",
      cell: ({ row }) =>
        row.original.email ? (
          <span className="break-all text-sm">{row.original.email}</span>
        ) : (
          <Dash />
        ),
    },
    {
      id: "section",
      header: "Section",
      accessorFn: (row) => row.section ?? "",
      cell: ({ row }) =>
        row.original.section ? (
          <span className="whitespace-nowrap text-sm">
            {row.original.section}
          </span>
        ) : (
          <Dash />
        ),
    },
  ]
  if (showEvent)
    columns.push({
      id: "event",
      header: "Event",
      accessorFn: (row) => row.event ?? "",
      cell: ({ row }) => row.original.event || <Dash />,
    })
  columns.push(
    {
      id: "registration",
      header: "Registration Status",
      accessorFn: (row) => row.registration ?? "",
      cell: ({ row }) => {
        const status = row.original.registration
        if (!status) return <Dash />
        return (
          <Badge
            variant="outline"
            className={
              status.toLowerCase() === "registered"
                ? badgeTone.green
                : statusTone(status)
            }
          >
            {capitalize(status)}
          </Badge>
        )
      },
    },
    {
      id: "attendance",
      header: "Attendance Status",
      accessorFn: (row) => row.status,
      cell: ({ row }) =>
        row.original.status ? (
          <Badge
            variant="outline"
            className={
              row.original.attended
                ? statusTone(row.original.status)
                : badgeTone.grey
            }
          >
            {statusText(row.original.status)}
          </Badge>
        ) : (
          <Dash />
        ),
    },
    {
      id: "punctuality",
      header: "Punctuality",
      accessorFn: punctuality,
      cell: ({ row }) =>
        row.original.isLate ? (
          <Badge variant="outline" className={badgeTone.amber}>
            Late
          </Badge>
        ) : row.original.attended ? (
          <Badge variant="outline" className={badgeTone.green}>
            On time
          </Badge>
        ) : (
          <Dash />
        ),
    },
    {
      id: "time_in",
      header: "Time-In",
      accessorFn: (row) => row.timeIn ?? "",
      cell: ({ row }) => <TimeCell value={row.original.timeIn} />,
    },
    {
      id: "time_out",
      header: "Time-Out",
      accessorFn: (row) => row.timeOut ?? "",
      cell: ({ row }) => <TimeCell value={row.original.timeOut} />,
    },
    {
      id: "method",
      header: "Method",
      accessorFn: methodText,
      cell: ({ row }) => <MethodCell row={row.original} />,
    },
    {
      id: "scanned_by",
      header: "Scanned By",
      accessorFn: (row) => row.scannedBy ?? "",
      cell: ({ row }) =>
        row.original.scannedBy ? (
          <span className="text-sm text-muted-foreground">
            {row.original.scannedBy}
          </span>
        ) : (
          <Dash />
        ),
    },
    {
      id: "recorded",
      header: "Recorded",
      accessorFn: (row) => row.recorded ?? "",
      cell: ({ row }) =>
        row.original.recorded ? (
          <div className="flex items-center gap-1 whitespace-nowrap">
            <Calendar
              className="h-4 w-4 text-muted-foreground"
              aria-hidden="true"
            />
            <span>{format(new Date(row.original.recorded), "PPpp")}</span>
          </div>
        ) : (
          <Dash />
        ),
    },
    {
      id: "actions",
      header: "Actions",
      cell: function ActionsCell({ row }) {
        const { user } = useAuth()
        const isAdmin = user?.role === "admin" || user?.role === "super_admin"
        return isAdmin ? <CorrectAction row={row.original} /> : null
      },
    },
  )
  return columns
}

// Export and Print of the ticked rows. Credential values stay out.
export function attendeeSelection({
  showEvent,
  csvName,
}: {
  showEvent: boolean
  csvName: string
}) {
  return {
    getRowId: (row: AttendeeRow) => row.id,
    getRowLabel: (row: AttendeeRow) =>
      row.name || row.studentNumber || "attendee",
    csvName,
    csvRows: (rows: AttendeeRow[]) => [
      [
        "Attendee",
        "Student number",
        "Email",
        "Section",
        ...(showEvent ? ["Event"] : []),
        "Registration",
        "Attendance",
        "Punctuality",
        "Time-In",
        "Time-Out",
        "Method",
        "Scanned by",
        "Recorded",
      ],
      ...rows.map((row) => [
        row.name,
        row.studentNumber ?? "",
        row.email ?? "",
        row.section ?? "",
        ...(showEvent ? [row.event ?? ""] : []),
        row.registration ?? "",
        row.status ? statusText(row.status) : "",
        row.attended ? punctuality(row) : "",
        clock(row.timeIn),
        clock(row.timeOut),
        row.method
          ? (methods[row.method.toLowerCase()]?.label ?? row.method)
          : "",
        row.scannedBy ?? "",
        row.recorded ? format(new Date(row.recorded), "PPpp") : "",
      ]),
    ],
  }
}
