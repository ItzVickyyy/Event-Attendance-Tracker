import { CalendarDays, CircleCheck, CircleDot, FilePen } from "lucide-react"

import { SummaryCard } from "@/components/Common/SummaryCard"

// The four figures above the Events table, in the Dashboard summary card
// layout. They count every event of the selected academic year, whatever the
// table filters are. An event with no status counts as a draft, as the table.
export function EventsOverview({
  events,
  loading,
}: {
  events: { status?: string | null }[] | undefined
  loading: boolean
}) {
  const count = (status: string) =>
    events?.filter((event) => (event.status ?? "draft") === status).length

  return (
    <section
      aria-label="Overview"
      className="grid grid-cols-2 gap-3 sm:gap-4 2xl:grid-cols-4"
    >
      <SummaryCard
        title="Total Events"
        value={events?.length}
        loading={loading}
        description="Events in the selected academic year"
        icon={CalendarDays}
      />
      <SummaryCard
        title="Open Events"
        value={count("open")}
        loading={loading}
        description="Events open for attendance"
        icon={CircleDot}
      />
      <SummaryCard
        title="Draft Events"
        value={count("draft")}
        loading={loading}
        description="Events not yet opened"
        icon={FilePen}
      />
      <SummaryCard
        title="Closed Events"
        value={count("closed")}
        loading={loading}
        description="Events that have ended"
        icon={CircleCheck}
      />
    </section>
  )
}
