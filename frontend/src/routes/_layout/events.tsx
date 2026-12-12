import { useQuery, useSuspenseQuery } from "@tanstack/react-query"
import { createFileRoute, Outlet, useRouterState } from "@tanstack/react-router"
import { Plus, Search, X } from "lucide-react"
import { Suspense, useState } from "react"
import { type EventPublic, EventsService } from "@/client"
import { DataTable } from "@/components/Common/DataTable"
import { DateRangeField } from "@/components/Common/DateRangeField"
import { LoadingState } from "@/components/Common/FeedbackState"
import { formControlClass } from "@/components/Common/formStyles"
import { TabBand } from "@/components/Common/TabBand"
import AddEvent from "@/components/Events/AddEvent"
import { eventsColumns, eventsSelection } from "@/components/Events/columns"
import { EventsOverview } from "@/components/Events/EventsOverview"
import { Button } from "@/components/ui/button"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { useAcademicYear } from "@/context/AcademicYearContext"

function getEventsQueryOptions(academicYearId: string | undefined) {
  return {
    queryFn: async () => {
      const limit = 100
      const firstPage = await EventsService.readEvents({
        query: {
          skip: 0,
          limit,
          academic_year_id: academicYearId,
        },
      })
      const events = [...firstPage.data.data]
      const remainingOffsets = Array.from(
        {
          length: Math.ceil(Math.max(0, firstPage.data.count - limit) / limit),
        },
        (_, index) => (index + 1) * limit,
      )

      // Fetch a few pages at a time to reduce serial waits on mobile networks
      // without sending every request at once for large event histories.
      const batchSize = 4
      for (let index = 0; index < remainingOffsets.length; index += batchSize) {
        const batchOffsets = remainingOffsets.slice(index, index + batchSize)
        const pages = await Promise.all(
          batchOffsets.map((skip) =>
            EventsService.readEvents({
              query: {
                skip,
                limit,
                academic_year_id: academicYearId,
              },
            }),
          ),
        )
        for (const page of pages) events.push(...page.data.data)
      }

      return { data: events, count: firstPage.data.count }
    },
    queryKey: ["events", academicYearId],
  }
}

export const Route = createFileRoute("/_layout/events")({
  component: Events,
  head: () => ({
    meta: [
      {
        title: "Events - Event Attendance Tracker",
      },
    ],
  }),
})

type EventFilters = {
  search: string
  status: string
  mode: string
  startDate: string
  endDate: string
}

const noFilters: EventFilters = {
  search: "",
  status: "all",
  mode: "all",
  startDate: "",
  endDate: "",
}

// Events holds the draft and open events; Archive holds the closed ones.
// ASSUMPTION: the owner did not define Archive; this matches the Records Archive.
const TAB_KEY = "events-page-tab"
const TABS = [
  { id: "events", label: "Events" },
  { id: "archive", label: "Archive" },
] as const
type Tab = (typeof TABS)[number]["id"]

function readSavedTab(): Tab {
  try {
    return sessionStorage.getItem(TAB_KEY) === "archive" ? "archive" : "events"
  } catch {
    return "events"
  }
}

const isArchived = (event: EventPublic) => event.status === "closed"

const STATUSES = [
  { value: "all", label: "All statuses" },
  { value: "draft", label: "Draft" },
  { value: "open", label: "Open" },
] as const

const MODES = [
  { value: "all", label: "All modes" },
  { value: "time_in_only", label: "Time-In Only" },
  { value: "time_in_time_out", label: "Time-In & Time-Out" },
] as const

const filterLabelClass =
  "flex min-w-0 flex-col gap-1.5 text-xs font-medium text-muted-foreground"
const selectTriggerClass = "w-full data-[size=default]:h-11"

function matches(event: EventPublic, f: EventFilters) {
  if (f.status !== "all" && (event.status ?? "draft") !== f.status) return false
  if (f.mode !== "all" && event.attendance_mode !== f.mode) return false
  // Event dates are YYYY-MM-DD text, so plain comparison orders them by day.
  if (f.startDate && event.event_date < f.startDate) return false
  if (f.endDate && event.event_date > f.endDate) return false
  const words = f.search.toLowerCase().split(/\s+/).filter(Boolean)
  if (words.length === 0) return true
  const text = `${event.event_name} ${event.description ?? ""}`.toLowerCase()
  return words.every((word) => text.includes(word))
}

function EventsTableContent({
  filters,
  onChange,
  tab,
}: {
  filters: EventFilters
  onChange: (next: EventFilters) => void
  tab: Tab
}) {
  const { data: eventsResponse } = useSuspenseQuery(
    getEventsQueryOptions(useAcademicYear().activeAcademicYear?.id),
  )
  const archive = tab === "archive"
  const events = eventsResponse.data.filter((event) =>
    archive ? isArchived(event) : !isArchived(event),
  )
  const set = (patch: Partial<EventFilters>) =>
    onChange({ ...filters, ...patch })

  const rangeInvalid = Boolean(
    filters.startDate && filters.endDate && filters.startDate > filters.endDate,
  )
  const hasFilters = JSON.stringify(filters) !== JSON.stringify(noFilters)
  const filtered = rangeInvalid ? [] : events.filter((e) => matches(e, filters))

  return (
    <DataTable
      filters={
        <div
          className={`grid min-w-0 gap-3 sm:grid-cols-2 ${
            archive
              ? "xl:grid-cols-[2fr_minmax(0,1fr)_17.5rem]"
              : "xl:grid-cols-[2fr_repeat(2,minmax(0,1fr))_17.5rem]"
          }`}
        >
          <label className={`${filterLabelClass} sm:col-span-2 xl:col-span-1`}>
            <span>Search</span>
            <span className="relative block">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <input
                name="search"
                type="search"
                aria-label="Search events"
                value={filters.search}
                onChange={(event) => set({ search: event.target.value })}
                placeholder="Event name or description"
                className={`${formControlClass} pl-9`}
              />
            </span>
          </label>
          {archive ? null : (
            <label htmlFor="events-status-filter" className={filterLabelClass}>
              <span>Status</span>
              <Select
                value={filters.status}
                onValueChange={(value) => set({ status: value })}
              >
                <SelectTrigger
                  id="events-status-filter"
                  className={selectTriggerClass}
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {STATUSES.map((item) => (
                    <SelectItem key={item.value} value={item.value}>
                      {item.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </label>
          )}
          <label htmlFor="events-mode-filter" className={filterLabelClass}>
            <span>Mode</span>
            <Select
              value={filters.mode}
              onValueChange={(value) => set({ mode: value })}
            >
              <SelectTrigger
                id="events-mode-filter"
                className={selectTriggerClass}
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {MODES.map((item) => (
                  <SelectItem key={item.value} value={item.value}>
                    {item.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </label>
          <DateRangeField
            className="sm:col-span-2 xl:col-span-1"
            label="Event date"
            fromLabel="Event date from"
            toLabel="Event date to"
            from={filters.startDate}
            to={filters.endDate}
            onFromChange={(value) => set({ startDate: value })}
            onToChange={(value) => set({ endDate: value })}
          />
        </div>
      }
      columns={eventsColumns}
      data={filtered}
      selection={eventsSelection}
      emptyTitle={
        rangeInvalid
          ? "Check the dates."
          : archive
            ? "No archived events"
            : "No events found"
      }
      emptyDescription={
        rangeInvalid
          ? "The start date must be on or before the end date."
          : hasFilters
            ? "Try other words or dates, or clear the filters."
            : archive
              ? "Closed events appear here."
              : "Add a new event to get started"
      }
      emptyAction={
        !hasFilters && !archive && !rangeInvalid ? (
          <AddEvent
            trigger={
              <Button type="button" variant="outline" className="min-h-11">
                <Plus aria-hidden="true" />
                Add your first event
              </Button>
            }
          />
        ) : hasFilters ? (
          <Button
            type="button"
            variant="outline"
            className="min-h-11"
            onClick={() => onChange(noFilters)}
          >
            <X aria-hidden="true" />
            Reset filters
          </Button>
        ) : undefined
      }
    />
  )
}

function Events() {
  const pathname = useRouterState({
    select: (state) => state.location.pathname,
  })
  const [filters, setFilters] = useState<EventFilters>(noFilters)
  const [tab, setTab] = useState<Tab>(readSavedTab)
  const changeTab = (next: Tab) => {
    setTab(next)
    // The Status choices differ per tab, so start the filters over.
    setFilters(noFilters)
    try {
      sessionStorage.setItem(TAB_KEY, next)
    } catch {
      // Storage may be unavailable; the tab still changes.
    }
  }
  const eventsQuery = useQuery({
    ...getEventsQueryOptions(useAcademicYear().activeAcademicYear?.id),
    enabled: pathname === "/events" || pathname === "/events/",
  })

  if (pathname !== "/events" && pathname !== "/events/") {
    return <Outlet />
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
            Events
          </h1>
        </div>
        <AddEvent />
      </div>
      <EventsOverview
        events={eventsQuery.data?.data}
        loading={eventsQuery.isLoading}
      />
      <div>
        <TabBand
          label="Events sections"
          tabs={TABS}
          value={tab}
          onChange={changeTab}
        />
        <Suspense
          fallback={
            <DataTable
              columns={[]}
              data={[]}
              state={<LoadingState title="Loading events…" />}
            />
          }
        >
          <EventsTableContent
            filters={filters}
            onChange={setFilters}
            tab={tab}
          />
        </Suspense>
      </div>
    </div>
  )
}

export default Events
