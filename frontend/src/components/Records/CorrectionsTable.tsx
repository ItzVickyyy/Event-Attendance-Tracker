import { useQuery } from "@tanstack/react-query"
import type { ColumnDef } from "@tanstack/react-table"
import { useState } from "react"
import {
  type AttendanceCorrectionPublic,
  AttendanceCorrectionsService,
} from "@/client"
import { attendanceLabel } from "@/components/Attendance/attendanceLabel"
import { DataTable } from "@/components/Common/DataTable"
import { ErrorState, LoadingState } from "@/components/Common/FeedbackState"
import {
  FilterSearch,
  FilterSelect,
  ResetFiltersButton,
} from "@/components/Common/FilterControls"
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

const STATUS_OPTIONS = [
  { value: "all", label: "All statuses" },
  { value: "present", label: attendanceLabel("present") },
  { value: "time_in_only", label: attendanceLabel("time_in_only") },
  { value: "completed", label: attendanceLabel("completed") },
  { value: "incomplete", label: attendanceLabel("incomplete") },
  { value: "absent", label: attendanceLabel("absent") },
] as const

export function CorrectionsTable() {
  const query = useCorrections()
  const allRows = query.data?.data.data ?? []
  const [searchText, setSearchText] = useState("")
  const [event, setEvent] = useState("all")
  const [status, setStatus] = useState("all")
  const filtersActive = searchText !== "" || event !== "all" || status !== "all"
  const resetFilters = () => {
    setSearchText("")
    setEvent("all")
    setStatus("all")
  }
  // The list is already in the browser (newest 1000), so filter it here.
  // Every typed word must appear in the attendee, student number, reason or
  // the name of who corrected it.
  const eventNames = [
    ...new Set(allRows.map((row) => row.event_name).filter(Boolean)),
  ].sort() as string[]
  const words = searchText.toLowerCase().split(/\s+/).filter(Boolean)
  const rows = allRows.filter((row) => {
    if (event !== "all" && row.event_name !== event) return false
    if (status !== "all" && row.new_status !== status) return false
    const text = [
      row.attendee_name,
      row.student_number,
      row.reason,
      row.corrected_by_name,
    ]
      .join(" ")
      .toLowerCase()
    return words.every((word) => text.includes(word))
  })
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
      filters={
        <div className="grid min-w-0 gap-3 sm:grid-cols-2 lg:grid-cols-[2fr_repeat(2,minmax(0,1fr))]">
          <FilterSearch
            value={searchText}
            onChange={setSearchText}
            placeholder="Name, student number, reason or corrected by"
          />
          <FilterSelect
            id="corrections-event"
            label="Event"
            value={event}
            onChange={setEvent}
            options={[
              { value: "all", label: "All events" },
              ...eventNames.map((name) => ({ value: name, label: name })),
            ]}
          />
          <FilterSelect
            id="corrections-status"
            label="New Status"
            value={status}
            onChange={setStatus}
            options={STATUS_OPTIONS}
          />
          {filtersActive ? (
            <div className="flex justify-end sm:col-span-full">
              <ResetFiltersButton onClick={resetFilters} />
            </div>
          ) : null}
        </div>
      }
      emptyTitle={
        filtersActive ? "No matching corrections" : "No correction records"
      }
      emptyDescription={
        filtersActive
          ? "Try a different search or reset the filters."
          : "Corrections made to attendance records appear here."
      }
    />
  )
}
