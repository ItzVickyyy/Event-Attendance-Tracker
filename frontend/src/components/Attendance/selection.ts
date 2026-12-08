import { format } from "date-fns"
import type { AttendancePublic } from "@/client"

const time = (value?: string | null) =>
  value ? format(new Date(value), "p") : ""

// Batch selection for the attendance record tables (Records and Class
// Representative Records): what Export and Print give for the ticked rows.
export const attendanceSelection = {
  getRowId: (row: AttendancePublic) => row.id,
  getRowLabel: (row: AttendancePublic) =>
    row.person_name || row.student_number || "attendee",
  csvName: "attendance-records",
  csvRows: (rows: AttendancePublic[]) => [
    [
      "Attendee",
      "Student number",
      "Event",
      "Time-In",
      "Time-Out",
      "Status",
      "Method",
      "Scanned by",
      "Recorded",
    ],
    ...rows.map((row) => [
      row.person_name ?? "",
      row.student_number ?? "",
      row.event_name ?? "",
      time(row.time_in),
      time(row.time_out),
      row.status ? String(row.status).replace(/_/g, " ") : "",
      row.scan_method ? String(row.scan_method).toUpperCase() : "",
      row.scanned_by_name ?? "",
      row.created_at ? format(new Date(row.created_at), "PPpp") : "",
    ]),
  ],
}
