import { keepPreviousData, useQuery } from "@tanstack/react-query"
import { createFileRoute } from "@tanstack/react-router"
import { Activity } from "lucide-react"
import { useState } from "react"
import { DataTable } from "@/components/Common/DataTable"
import { statusTone } from "@/components/Common/statusStyles"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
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

const PAGE_SIZE = 25
const FILTERS = [
  { value: undefined, label: "All" },
  { value: "success", label: "Successful" },
  { value: "failure", label: "Failed" },
] as const

function ActivityLog() {
  const { user } = useAuth()
  const [page, setPage] = useState(0)
  const [outcome, setOutcome] = useState<"success" | "failure">()
  const activity = useQuery({
    queryKey: ["activity", user?.id, outcome, page],
    queryFn: () =>
      readActivity({ skip: page * PAGE_SIZE, limit: PAGE_SIZE, outcome }),
    placeholderData: keepPreviousData,
    enabled: Boolean(user?.id),
  })
  const rows = activity.data?.data ?? []
  const count = activity.data?.count ?? 0

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
          Activity Log
        </h1>
      </div>

      <DataTable<Entry, unknown>
        title="Activity"
        icon={Activity}
        description="Actions recorded in the system."
        filters={
          <fieldset className="flex flex-wrap gap-2">
            <legend className="sr-only">Show</legend>
            {FILTERS.map((filter) => (
              <Button
                key={filter.label}
                type="button"
                variant={outcome === filter.value ? "default" : "outline"}
                aria-pressed={outcome === filter.value}
                onClick={() => {
                  setOutcome(filter.value)
                  setPage(0)
                }}
              >
                {filter.label}
              </Button>
            ))}
          </fieldset>
        }
        data={rows}
        getRowKey={(r) => String(r.id)}
        manual={{
          total: count,
          pageIndex: page,
          pageSize: PAGE_SIZE,
          onPageChange: setPage,
        }}
        emptyTitle={
          activity.isPending
            ? "Loading activity..."
            : activity.isError
              ? "The activity log could not be loaded."
              : "No activity to show yet."
        }
        emptyDescription={
          activity.isError ? "Reload the page to try again." : undefined
        }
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
