import { keepPreviousData, useQuery } from "@tanstack/react-query"
import { createFileRoute, redirect } from "@tanstack/react-router"
import { Search, X } from "lucide-react"
import { useEffect, useState } from "react"
import { UsersService } from "@/client"
import { DataTable } from "@/components/Common/DataTable"
import { DateRangeField } from "@/components/Common/DateRangeField"
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from "@/components/Common/FeedbackState"
import { formControlClass } from "@/components/Common/formStyles"
import { statusTone } from "@/components/Common/statusStyles"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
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
  areaLabel,
  formatActivityTime,
  readActivity,
  readActivityOptions,
} from "@/lib/activity"

export const Route = createFileRoute("/_layout/activity-log")({
  // Class Representatives have no Activity Log.
  beforeLoad: async () => {
    const { data: user } = await UsersService.readUserMe()
    if (user.role === "class_representative" && !user.is_superuser) {
      throw redirect({ to: "/dashboard" })
    }
  },
  component: ActivityLog,
  head: () => ({
    meta: [{ title: "Activity Log - Event Attendance Tracker" }],
  }),
})

type Entry = Awaited<ReturnType<typeof readActivity>>["data"][number]
const actor = (r: Entry) => r.actor_name ?? "Removed account"

const filterLabelClass =
  "flex min-w-0 flex-col gap-1.5 text-xs font-medium text-muted-foreground"
const selectTriggerClass = "w-full data-[size=default]:h-11"

const RESULTS = [
  { value: "all", label: "All results" },
  { value: "success", label: "Successful" },
  { value: "failure", label: "Failed" },
] as const

function ActivityLog() {
  const { user } = useAuth()
  const [search, setSearch] = useState("")
  const [debouncedSearch, setDebouncedSearch] = useState("")
  const [area, setArea] = useState("all")
  const [outcome, setOutcome] = useState("all")
  const [actorId, setActorId] = useState("all")
  const [startDate, setStartDate] = useState("")
  const [endDate, setEndDate] = useState("")
  const [page, setPage] = useState(0)
  const [pageSize, setPageSize] = useState(10)

  useEffect(() => {
    const timer = window.setTimeout(
      () => setDebouncedSearch(search.trim()),
      300,
    )
    return () => window.clearTimeout(timer)
  }, [search])

  // Any filter change returns to the first page.
  // biome-ignore lint/correctness/useExhaustiveDependencies: the filters are the trigger.
  useEffect(() => {
    setPage(0)
  }, [debouncedSearch, area, outcome, actorId, startDate, endDate])

  const rangeInvalid = Boolean(startDate && endDate && startDate > endDate)
  const hasFilters =
    search.trim() !== "" ||
    area !== "all" ||
    outcome !== "all" ||
    actorId !== "all" ||
    startDate !== "" ||
    endDate !== ""
  const resetFilters = () => {
    setSearch("")
    setArea("all")
    setOutcome("all")
    setActorId("all")
    setStartDate("")
    setEndDate("")
  }

  const options = useQuery({
    queryKey: ["activity-options", user?.id],
    queryFn: readActivityOptions,
    enabled: Boolean(user?.id),
  })
  const areas = options.data?.areas ?? []
  // Only accounts that may see everyone's actions get a list of people.
  const actors = options.data?.actors ?? []
  const showUserFilter = actors.length > 0

  const activity = useQuery({
    queryKey: [
      "activity",
      user?.id,
      debouncedSearch,
      area,
      outcome,
      showUserFilter ? actorId : "all",
      startDate,
      endDate,
      page,
      pageSize,
    ],
    queryFn: () =>
      readActivity({
        skip: page * pageSize,
        limit: pageSize,
        q: debouncedSearch || undefined,
        area: area === "all" ? undefined : area,
        outcome:
          outcome === "all" ? undefined : (outcome as "success" | "failure"),
        actor_user_id:
          showUserFilter && actorId !== "all" ? actorId : undefined,
        date_from: startDate || undefined,
        date_to: endDate || undefined,
      }),
    placeholderData: keepPreviousData,
    enabled: Boolean(user?.id) && !rangeInvalid,
  })
  const rows = activity.data?.data ?? []
  const count = activity.data?.count ?? 0
  // Loading or error replaces the table inside the card, so the filters stay.
  const listState = rangeInvalid ? (
    <EmptyState
      title="Check the dates."
      description="The start date must be on or before the end date."
    />
  ) : activity.isPending ? (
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
        filters={
          <div
            className={`grid min-w-0 gap-3 sm:grid-cols-2 ${showUserFilter ? "xl:grid-cols-[2fr_repeat(3,minmax(0,1fr))_17.5rem]" : "xl:grid-cols-[2fr_repeat(2,minmax(0,1fr))_17.5rem]"}`}
          >
            <label
              className={`${filterLabelClass} sm:col-span-2 xl:col-span-1`}
            >
              <span>Search</span>
              <span className="relative block">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                  aria-hidden="true"
                />
                <input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Person, action or area"
                  className={`${formControlClass} pl-9`}
                />
              </span>
            </label>
            <label htmlFor="activity-area-filter" className={filterLabelClass}>
              <span>Area</span>
              <Select value={area} onValueChange={setArea}>
                <SelectTrigger
                  id="activity-area-filter"
                  className={selectTriggerClass}
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All areas</SelectItem>
                  {areas.map((value) => (
                    <SelectItem key={value} value={value}>
                      {areaLabel(value)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </label>
            <label
              htmlFor="activity-result-filter"
              className={filterLabelClass}
            >
              <span>Result</span>
              <Select value={outcome} onValueChange={setOutcome}>
                <SelectTrigger
                  id="activity-result-filter"
                  className={selectTriggerClass}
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
            {showUserFilter ? (
              <label
                htmlFor="activity-user-filter"
                className={filterLabelClass}
              >
                <span>User</span>
                <Select value={actorId} onValueChange={setActorId}>
                  <SelectTrigger
                    id="activity-user-filter"
                    className={selectTriggerClass}
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All users</SelectItem>
                    {actors.map((item) => (
                      <SelectItem key={item.id} value={item.id}>
                        {item.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </label>
            ) : null}
            <DateRangeField
              className="sm:col-span-2 xl:col-span-1"
              label="Date range"
              fromLabel="Start date"
              toLabel="End date"
              from={startDate}
              to={endDate}
              onFromChange={setStartDate}
              onToChange={setEndDate}
            />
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
        emptyTitle={
          hasFilters ? "No activity matches." : "No activity to show yet."
        }
        emptyDescription={
          hasFilters
            ? "Try other words or dates, or clear the filters."
            : "Recorded actions will appear here."
        }
        emptyAction={
          hasFilters ? (
            <Button
              type="button"
              variant="outline"
              className="min-h-11"
              onClick={resetFilters}
            >
              <X aria-hidden="true" />
              Reset filters
            </Button>
          ) : undefined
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
