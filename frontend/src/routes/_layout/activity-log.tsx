import { keepPreviousData, useQuery } from "@tanstack/react-query"
import { createFileRoute } from "@tanstack/react-router"
import { Activity } from "lucide-react"
import { useState } from "react"
import { DataTable } from "@/components/Common/DataTable"
import { ErrorState, LoadingState } from "@/components/Common/FeedbackState"
import { statusTone } from "@/components/Common/statusStyles"
import { Badge } from "@/components/ui/badge"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import useAuth from "@/hooks/useAuth"
import {
  activityArea,
  activityTitle,
  formatActivityTime,
  readActivity,
} from "@/lib/activity"

export const Route = createFileRoute("/_layout/activity-log")({
  component: ActivityLog,
  head: () => ({
    meta: [{ title: "Activity Log - Event Attendance Tracker" }],
  }),
})

type Entry = Awaited<ReturnType<typeof readActivity>>["data"][number]
const actor = (r: Entry) => r.actor_name ?? "Removed account"

const filterLabelClass =
  "flex min-w-0 flex-col gap-1.5 text-xs font-medium text-muted-foreground sm:max-w-56"

const RESULTS = [
  { value: "all", label: "All results" },
  { value: "success", label: "Successful" },
  { value: "failure", label: "Failed" },
] as const

function ActivityLog() {
  const { user } = useAuth()
  const [page, setPage] = useState(0)
  const [pageSize, setPageSize] = useState(10)
  const [outcome, setOutcome] = useState<"success" | "failure">()
  const activity = useQuery({
    queryKey: ["activity", user?.id, outcome, page, pageSize],
    queryFn: () =>
      readActivity({ skip: page * pageSize, limit: pageSize, outcome }),
    placeholderData: keepPreviousData,
    enabled: Boolean(user?.id),
  })
  const rows = activity.data?.data ?? []
  const count = activity.data?.count ?? 0
  // Loading or error replaces the table inside the card, so the filter stays.
  const listState = activity.isPending ? (
    <LoadingState title="Loading activity..." />
  ) : activity.isError ? (
    <ErrorState
      title="The activity log could not be loaded."
      description="Check your connection and try again."
      onRetry={() => activity.refetch()}
    />
  ) : undefined

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
            Activity Log
          </h1>
        </div>
      </div>

      <DataTable<Entry, unknown>
        title="Activity"
        icon={Activity}
        description="Actions recorded in the system."
        filters={
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <label
              htmlFor="activity-result-filter"
              className={filterLabelClass}
            >
              <span>Result</span>
              <Select
                value={outcome ?? "all"}
                onValueChange={(value) => {
                  setOutcome(
                    value === "all"
                      ? undefined
                      : (value as "success" | "failure"),
                  )
                  setPage(0)
                }}
              >
                <SelectTrigger
                  id="activity-result-filter"
                  className="w-full data-[size=default]:h-11 sm:w-56"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {RESULTS.map((item) => (
                    <SelectItem key={item.value} value={item.value}>
                      {item.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </label>
          </div>
        }
        data={listState ? [] : rows}
        getRowKey={(r) => String(r.id)}
        manual={{
          total: count,
          pageIndex: page,
          pageSize,
          onPageChange: setPage,
          onPageSizeChange: (size) => {
            setPageSize(size)
            setPage(0)
          },
        }}
        state={listState}
        emptyTitle="No activity to show yet."
        columns={[
          {
            accessorKey: "occurred_at",
            header: "Date and time",
            cell: ({ row }) => (
              <span className="font-semibold tabular-nums">
                {formatActivityTime(row.original.occurred_at)}
              </span>
            ),
          },
          {
            id: "user",
            header: "User",
            accessorFn: actor,
            cell: ({ row }) => actor(row.original),
          },
          {
            id: "action",
            header: "Action",
            accessorFn: activityTitle,
            cell: ({ row }) => activityTitle(row.original),
          },
          {
            id: "area",
            header: "Area",
            accessorFn: activityArea,
            cell: ({ row }) => activityArea(row.original),
          },
          {
            accessorKey: "outcome",
            header: "Result",
            cell: ({ row }) => (
              <Badge
                variant="outline"
                className={statusTone(row.original.outcome)}
              >
                {row.original.outcome === "success" ? "Success" : "Failed"}
              </Badge>
            ),
          },
        ]}
        selection={{
          getRowId: (r) => String(r.id),
          getRowLabel: activityTitle,
          csvName: "activity-log",
          csvRows: (list) => [
            ["Date and time", "User", "Action", "Area", "Result"],
            ...list.map((r) => [
              formatActivityTime(r.occurred_at),
              actor(r),
              activityTitle(r),
              activityArea(r),
              r.outcome,
            ]),
          ],
        }}
      />
    </div>
  )
}
