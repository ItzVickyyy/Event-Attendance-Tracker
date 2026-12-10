import { useQuery } from "@tanstack/react-query"
import { createFileRoute } from "@tanstack/react-router"
import type { ColumnDef } from "@tanstack/react-table"
import { CalendarDays, Clock3, UserCheck, UsersRound } from "lucide-react"
import { useState } from "react"
import { type EventAttendanceRow, ReportsService } from "@/client"
import { DataTable } from "@/components/Common/DataTable"
import { DateRangeField } from "@/components/Common/DateRangeField"
import { ResetFiltersButton } from "@/components/Common/FilterControls"
import { SummaryCard } from "@/components/Common/SummaryCard"
import { statusTone } from "@/components/Common/statusStyles"
import { Badge } from "@/components/ui/badge"
import { useAcademicYear } from "@/context/AcademicYearContext"

export const Route = createFileRoute("/_layout/administration/reports")({
  component: ManagementReports,
  head: () => ({
    meta: [{ title: "Management Reports - Event Attendance Tracker" }],
  }),
})

const statusLabel = (status: string) =>
  status.charAt(0).toUpperCase() + status.slice(1)

const rateText = (rate: number | null | undefined) =>
  rate === null || rate === undefined ? "—" : `${rate}%`

const columns: ColumnDef<EventAttendanceRow>[] = [
  {
    id: "event",
    header: "Event",
    accessorFn: (row) => row.event_name,
    cell: ({ row }) => (
      <div>
        <p className="font-medium">{row.original.event_name}</p>
        <p className="font-mono text-xs text-muted-foreground">
          {row.original.event_date}
        </p>
      </div>
    ),
  },
  {
    id: "status",
    header: "Status",
    accessorFn: (row) => statusLabel(row.status),
    cell: ({ row }) => (
      <Badge variant="outline" className={statusTone(row.original.status)}>
        {statusLabel(row.original.status)}
      </Badge>
    ),
  },
  { accessorKey: "registered", header: "Registered" },
  { accessorKey: "attended", header: "Attended" },
  { accessorKey: "late", header: "Late" },
  { accessorKey: "nfc", header: "NFC" },
  { accessorKey: "qr", header: "QR" },
  { accessorKey: "manual", header: "Manual" },
  {
    id: "rate",
    header: "Rate",
    accessorFn: (row) => row.attendance_rate ?? -1,
    cell: ({ row }) => rateText(row.original.attendance_rate),
  },
]

// Management Reports: aggregate attendance figures only, no names or cards.
function ManagementReports() {
  const { activeAcademicYear } = useAcademicYear()
  const [from, setFrom] = useState("")
  const [to, setTo] = useState("")
  const rangeInvalid = from !== "" && to !== "" && from > to
  const hasFilters = from !== "" || to !== ""

  const query = useQuery({
    queryKey: [
      "reports",
      "attendance-by-event",
      activeAcademicYear?.id,
      from,
      to,
    ],
    enabled: !rangeInvalid,
    queryFn: async () =>
      (
        await ReportsService.attendanceByEvent({
          query: {
            academic_year_id: activeAcademicYear?.id,
            date_from: from || undefined,
            date_to: to || undefined,
          },
        })
      ).data,
  })
  const report = query.data
  const loading = query.isLoading

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
        Management Reports
      </h1>
      <section
        aria-label="Overview"
        className="grid grid-cols-2 gap-3 sm:gap-4 2xl:grid-cols-4"
      >
        <SummaryCard
          title="Events"
          value={report?.events}
          loading={loading}
          description="Events in this report"
          icon={CalendarDays}
        />
        <SummaryCard
          title="Registered"
          value={report?.registered}
          loading={loading}
          description="Registrations for those events"
          icon={UsersRound}
        />
        <SummaryCard
          title="Attended"
          value={report?.attended}
          loading={loading}
          description={`Attendance rate ${rateText(report?.attendance_rate)}`}
          icon={UserCheck}
        />
        <SummaryCard
          title="Late"
          value={report?.late}
          loading={loading}
          description="Attendees who arrived late"
          icon={Clock3}
        />
      </section>
      <DataTable
        columns={columns}
        data={rangeInvalid ? [] : (report?.data ?? [])}
        getRowKey={(row) => row.event_id}
        title="Attendance by event"
        description="Registered, attended and late attendees of each event, and how they were scanned."
        selection={{
          getRowId: (row) => row.event_id,
          getRowLabel: (row) => row.event_name,
          csvName: "attendance-by-event",
          csvRows: (rows) => [
            [
              "Event",
              "Date",
              "Status",
              "Registered",
              "Attended",
              "Late",
              "NFC",
              "QR",
              "Manual",
              "Attendance rate (%)",
            ],
            ...rows.map((row) => [
              row.event_name,
              row.event_date,
              statusLabel(row.status),
              row.registered,
              row.attended,
              row.late,
              row.nfc,
              row.qr,
              row.manual,
              row.attendance_rate ?? "",
            ]),
          ],
        }}
        filters={
          <div className="grid min-w-0 gap-3 sm:grid-cols-2">
            <DateRangeField
              label="Event date"
              fromLabel="Event date from"
              toLabel="Event date to"
              from={from}
              to={to}
              onFromChange={setFrom}
              onToChange={setTo}
            />
          </div>
        }
        emptyTitle={
          rangeInvalid
            ? "Check the dates."
            : query.isError
              ? "Unable to load the report"
              : loading
                ? "Loading report..."
                : "No events found"
        }
        emptyDescription={
          hasFilters
            ? "Try other dates, or clear the filter."
            : "Events of the selected academic year appear here."
        }
        emptyAction={
          hasFilters ? (
            <ResetFiltersButton
              onClick={() => {
                setFrom("")
                setTo("")
              }}
            />
          ) : undefined
        }
      />
    </div>
  )
}
