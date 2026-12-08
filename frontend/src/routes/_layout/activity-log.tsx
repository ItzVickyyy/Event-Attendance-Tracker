import { keepPreviousData, useQuery } from "@tanstack/react-query"
import { createFileRoute } from "@tanstack/react-router"
import { useState } from "react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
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
  const pages = Math.max(1, Math.ceil(count / PAGE_SIZE))
  const seesEveryone = Boolean(
    user?.is_superuser ||
      user?.role === "super_admin" ||
      user?.role === "admin" ||
      user?.is_developer,
  )

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Activity Log</h1>
        <p className="mt-1 max-w-3xl text-sm text-muted-foreground">
          {seesEveryone
            ? "Changes made in the system by every account, newest first."
            : "Changes made with your account, newest first."}{" "}
          Signing in and viewing pages are not recorded.
        </p>
      </div>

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

      <Card>
        <CardContent>
          {activity.isPending ? (
            <p className="py-8 text-center text-sm text-muted-foreground">
              Loading activity...
            </p>
          ) : activity.isError ? (
            <div className="space-y-3 py-8 text-center">
              <p className="text-sm">The activity log could not be loaded.</p>
              <Button
                type="button"
                variant="outline"
                onClick={() => void activity.refetch()}
              >
                Try again
              </Button>
            </div>
          ) : rows.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">
              No activity to show yet.
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Date and time</TableHead>
                  <TableHead>User</TableHead>
                  <TableHead>Action</TableHead>
                  <TableHead>Area</TableHead>
                  <TableHead>Result</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell className="whitespace-nowrap tabular-nums">
                      {formatActivityTime(row.occurred_at)}
                    </TableCell>
                    <TableCell>{row.actor_name ?? "Removed account"}</TableCell>
                    <TableCell>{activityTitle(row)}</TableCell>
                    <TableCell>{activityArea(row)}</TableCell>
                    <TableCell>
                      <Badge
                        variant={
                          row.outcome === "success"
                            ? "secondary"
                            : "destructive"
                        }
                      >
                        {row.outcome === "success" ? "Success" : "Failed"}
                      </Badge>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-muted-foreground">
        <span>
          Page {page + 1} of {pages} ({count} total)
        </span>
        <div className="flex gap-2">
          <Button
            type="button"
            variant="outline"
            disabled={page === 0}
            onClick={() => setPage(page - 1)}
          >
            Previous
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={page + 1 >= pages}
            onClick={() => setPage(page + 1)}
          >
            Next
          </Button>
        </div>
      </div>
    </div>
  )
}
