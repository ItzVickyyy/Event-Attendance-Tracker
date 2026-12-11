import { useQuery } from "@tanstack/react-query"
import type { ColumnDef } from "@tanstack/react-table"
import {
  type AttendanceCorrectionPublic,
  AttendanceCorrectionsService,
} from "@/client"
import { attendanceLabel } from "@/components/Attendance/attendanceLabel"
import { DataTable } from "@/components/Common/DataTable"
import { ErrorState, LoadingState } from "@/components/Common/FeedbackState"
import { statusTone } from "@/components/Common/statusStyles"
import { Badge } from "@/components/ui/badge"

// Moved here from Administration > Attendance Corrections: the correction
// history, now the Corrections tab of the Records page.
export function useCorrections() {
  return useQuery({
    queryKey: ["attendance-corrections"],
    queryFn: () =>
      AttendanceCorrectionsService.correctionsReadAttendanceCorrections({
        query: { skip: 0, limit: 1000 },
      }),
  })
}

const Dash = () => <span className="text-muted-foreground">—</span>

const statusCell = (value: string | null | undefined) =>
  value ? (
    <Badge variant="outline" className={statusTone(value)}>
      {attendanceLabel(value)}
    </Badge>
  ) : (
    <Dash />
  )

const columns: ColumnDef<AttendanceCorrectionPublic>[] = [
  {
    id: "attendee",
    header: "Attendee",
    accessorFn: (row) => row.attendee_name ?? "",
    cell: ({ row }) =>
      row.original.attendee_name ? (
        <div className="min-w-28">
          <div className="font-semibold">{row.original.attendee_name}</div>
          <div className="font-mono text-xs text-muted-foreground">
            {row.original.student_number ?? "Walk-in"}
          </div>
        </div>
      ) : (
        <Dash />
      ),
  },
  {
    id: "event",
    header: "Event",
    accessorFn: (row) => row.event_name ?? "",
    cell: ({ row }) => row.original.event_name ?? <Dash />,
  },
  { accessorKey: "reason", header: "Reason" },
  {
    id: "corrected_by",
    header: "Corrected By",
    accessorFn: (row) => row.corrected_by_name ?? "",
    cell: ({ row }) => row.original.corrected_by_name ?? <Dash />,
  },
  {
    accessorKey: "old_status",
    header: "Old Status",
    cell: ({ row }) => statusCell(row.original.old_status),
  },
  {
    accessorKey: "new_status",
    header: "New Status",
    cell: ({ row }) => statusCell(row.original.new_status),
  },
  {
    accessorKey: "corrected_at",
    header: "Corrected At",
    cell: ({ row }) =>
      row.original.corrected_at ? (
        new Date(row.original.corrected_at).toLocaleString("en-US", {
          month: "short",
          day: "2-digit",
          year: "numeric",
          hour: "numeric",
          minute: "2-digit",
        })
      ) : (
        <Dash />
      ),
  },
]

export function CorrectionsTable() {
  const query = useCorrections()
  const rows = query.data?.data.data ?? []
  const state = query.isLoading ? (
    <LoadingState title="Loading correction history…" />
  ) : query.isError ? (
    <ErrorState
      title="Unable to load correction history."
      description="Check your connection and permissions, then try again."
      onRetry={() => void query.refetch()}
    />
  ) : undefined

  return (
    <DataTable
      columns={columns}
      data={rows}
      state={state}
      getRowKey={(row) => row.id}
      cardTitle="attendee"
      emptyTitle="No correction records"
      emptyDescription="Corrections made to attendance records appear here."
    />
  )
}
