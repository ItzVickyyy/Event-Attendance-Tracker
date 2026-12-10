import { useQuery } from "@tanstack/react-query"
import type { ColumnDef } from "@tanstack/react-table"
import {
  type AttendanceCorrectionPublic,
  AttendanceCorrectionsService,
} from "@/client"
import { DataTable } from "@/components/Common/DataTable"
import { ErrorState, LoadingState } from "@/components/Common/FeedbackState"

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

const columns: ColumnDef<AttendanceCorrectionPublic>[] = [
  {
    id: "record",
    header: "Record",
    accessorFn: () => "Attendance record",
    cell: () => "Attendance record",
  },
  { accessorKey: "reason", header: "Reason" },
  {
    accessorKey: "corrected_by",
    header: "Corrected By",
    cell: ({ row }) => row.original.corrected_by || "—",
  },
  {
    accessorKey: "old_status",
    header: "Old Status",
    cell: ({ row }) => row.original.old_status || "—",
  },
  {
    accessorKey: "new_status",
    header: "New Status",
    cell: ({ row }) => row.original.new_status || "—",
  },
  {
    accessorKey: "corrected_at",
    header: "Corrected At",
    cell: ({ row }) =>
      row.original.corrected_at
        ? new Date(row.original.corrected_at).toLocaleString()
        : "—",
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
      emptyTitle="No correction records"
      emptyDescription="Corrections made to attendance records appear here."
    />
  )
}
