import type { ColumnDef } from "@tanstack/react-table"
import { Keyboard, type LucideIcon, Nfc, Pencil, QrCode } from "lucide-react"
import { useState } from "react"
import type { AttendancePublic } from "@/client"
import { attendanceLabel } from "@/components/Attendance/attendanceLabel"
import { PersonCell } from "@/components/Common/PersonCell"
import { RowActions } from "@/components/Common/RowActions"
import { badgeTone, statusTone } from "@/components/Common/statusStyles"
import { Badge } from "@/components/ui/badge"
import type { SessionRosterEntry } from "@/data/attendanceSessions"
import useAuth from "@/hooks/useAuth"
import { formatClock, formatDateTime, formatDay } from "@/lib/dateFormat"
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

const statusText = attendanceLabel

const punctuality = (row: AttendeeRow) =>
  row.isLate ? "Late" : row.attended ? "On time" : "—"

const methodText = (row: AttendeeRow) => row.method ?? "—"

const methods: Record<string, { label: string; icon: LucideIcon }> = {
  nfc: { label: "NFC card", icon: Nfc },
  qr: { label: "QR code", icon: QrCode },
  manual: { label: "Manual search", icon: Keyboard },
}

// Time-In and Time-Out as "09:52:31 AM" (with seconds, two-digit hour).
const clock = (value?: string | null) =>
  formatClock(value, { seconds: true, padHour: true })

const Dash = () => <span className="text-muted-foreground">—</span>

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
  return <Dash />
}

function CorrectAction({ row }: { row: AttendeeRow }) {
  const [open, setOpen] = useState(false)
  if (!row.correction) return null
  return (
    <>
      <RowActions
        name={row.name}
        actions={[
          {
            label: "Correct",
            title: "Correct record",
            variant: "tintBlue",
            icon: <Pencil aria-hidden="true" />,
            onSelect: () => setOpen(true),
          },
        ]}
      />
      <AttendanceCorrectionDialog
        record={{
          name: row.name,
          subLabel: row.subLabel === "—" ? null : row.subLabel,
          section: row.section,
          event: row.event,
        }}
        attendance={{
          id: row.correction.id,
          time_in: row.timeIn,
          time_out: row.timeOut,
          status: row.correction.status as AttendancePublic["status"],
        }}
        isOpen={open}
        onClose={() => setOpen(false)}
      />
    </>
  )
}

// In and Out as two aligned lines (labels in one column, times in the next),
// the day not bold. Records: the day first. Live Roster: no day (the event has one).
function TimeCell({
  row,
  dateFirst,
}: {
  row: AttendeeRow
  dateFirst: boolean
}) {
  const day = (
    <span className="text-xs text-muted-foreground">
      {formatDay(row.timeIn ?? row.timeOut)}
    </span>
  )
  return (
    <div className="grid w-fit gap-1 whitespace-nowrap text-sm">
      {dateFirst ? day : null}
      <div className="grid grid-cols-[2.25rem_auto] items-baseline gap-y-1 tabular-nums">
        <span className="text-xs text-muted-foreground">In</span>
        <span className="font-semibold">{clock(row.timeIn) || "—"}</span>
        <span className="text-xs text-muted-foreground">Out</span>
        <span className="font-semibold">{clock(row.timeOut) || "—"}</span>
      </div>
    </div>
  )
}

export function attendeeColumns({
  showEvent,
  showActions = true,
}: {
  showEvent: boolean
  /** Class Representatives only read the records, so they get no Actions. */
  showActions?: boolean
}): ColumnDef<AttendeeRow>[] {
  const columns: ColumnDef<AttendeeRow>[] = [
    {
      accessorKey: "name",
      header: "Attendee",
      cell: ({ row }) => (
        <PersonCell
          name={row.original.name}
          id={row.original.subLabel === "—" ? null : row.original.subLabel}
          email={row.original.email}
        />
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
      // Wraps onto two lines instead of widening the table.
      cell: ({ row }) =>
        row.original.event ? (
          <span className="block max-w-40 whitespace-normal text-sm leading-snug">
            {row.original.event}
          </span>
        ) : (
          <Dash />
        ),
    })
  columns.push(
    {
      id: "time",
      header: "Time-In / Time-Out",
      accessorFn: (row) => row.timeIn ?? "",
      cell: ({ row }) =>
        row.original.timeIn || row.original.timeOut ? (
          <TimeCell row={row.original} dateFirst={showEvent} />
        ) : (
          <Dash />
        ),
    },
    {
      id: "attendance",
      header: "Attendance Status",
      accessorFn: (row) => row.status,
      cell: ({ row }) => {
        const item = row.original
        if (!item.status) return <Dash />
        return (
          <div className="grid justify-items-start gap-1">
            <Badge
              variant="outline"
              className={
                item.attended ? statusTone(item.status) : badgeTone.grey
              }
            >
              {statusText(item.status)}
            </Badge>
            {item.isLate ? (
              <Badge variant="outline" className={badgeTone.amber}>
                Late
              </Badge>
            ) : item.attended ? (
              <Badge variant="outline" className={badgeTone.green}>
                On time
              </Badge>
            ) : null}
          </div>
        )
      },
    },
    {
      id: "method",
      header: "Method",
      accessorFn: methodText,
      cell: ({ row }) => (
        <div className="grid justify-items-start gap-1">
          <MethodCell row={row.original} />
          {row.original.scannedBy ? (
            <span
              className="max-w-36 truncate text-xs text-muted-foreground"
              title={row.original.scannedBy}
            >
              by {row.original.scannedBy}
            </span>
          ) : null}
        </div>
      ),
    },
  )
  if (showActions)
    columns.push({
      id: "actions",
      header: "Actions",
      cell: function ActionsCell({ row }) {
        const { user } = useAuth()
        const isAdmin = user?.role === "admin" || user?.role === "super_admin"
        return isAdmin ? <CorrectAction row={row.original} /> : null
      },
    })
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
        row.status ? statusText(row.status) : "",
        row.attended ? punctuality(row) : "",
        clock(row.timeIn),
        clock(row.timeOut),
        row.method
          ? (methods[row.method.toLowerCase()]?.label ?? row.method)
          : "",
        row.scannedBy ?? "",
        row.recorded ? formatDateTime(row.recorded, { seconds: true }) : "",
      ]),
    ],
  }
}
