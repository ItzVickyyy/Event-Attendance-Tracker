import { useSuspenseQuery } from "@tanstack/react-query"
import { createFileRoute, Outlet, useRouterState } from "@tanstack/react-router"
import { Search } from "lucide-react"
import { Suspense, useState } from "react"
import { EventsService } from "@/client"
import { DataTable } from "@/components/Common/DataTable"
import { formControlClass } from "@/components/Common/formStyles"
import AddEvent from "@/components/Events/AddEvent"
import { eventsColumns, eventsSelection } from "@/components/Events/columns"
import PendingEvents from "@/components/Pending/PendingEvents"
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

function EventsTableContent({
  search,
  onSearchChange,
}: {
  search: string
  onSearchChange: (value: string) => void
}) {
  const { data: eventsResponse } = useSuspenseQuery(
    getEventsQueryOptions(useAcademicYear().activeAcademicYear?.id),
  )
  const events = eventsResponse.data

  let filtered = events
  if (search) {
    const pattern = search.toLowerCase()
    filtered = events.filter((e: { event_name: string }) =>
      e.event_name.toLowerCase().includes(pattern),
    )
  }

  return (
    <DataTable
      title="Event list"
      description="Events for the selected academic year."
      filters={
        <label className="relative block min-w-0 flex-1 sm:max-w-sm">
          <span className="sr-only">Search events</span>
          <Search
            className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <input
            name="search"
            type="search"
            value={search}
            onChange={(event) => onSearchChange(event.target.value)}
            placeholder="Search by event name..."
            className={`${formControlClass} pl-9`}
          />
        </label>
      }
      columns={eventsColumns}
      data={filtered}
      selection={eventsSelection}
      emptyTitle="No events found"
      emptyDescription={
        search
          ? "Try a different search term"
          : "Add a new event to get started"
      }
    />
  )
}

function Events() {
  const pathname = useRouterState({
    select: (state) => state.location.pathname,
  })
  const [search, setSearch] = useState("")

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
      <Suspense fallback={<PendingEvents />}>
        <EventsTableContent search={search} onSearchChange={setSearch} />
      </Suspense>
    </div>
  )
}

export default Events
