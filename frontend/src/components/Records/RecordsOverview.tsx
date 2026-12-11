import {
  CalendarDays,
  ClipboardCheck,
  ClipboardList,
  TriangleAlert,
} from "lucide-react"

import { SummaryCard } from "@/components/Common/SummaryCard"

// The four figures above the Records tabs, in the Dashboard summary card
// layout. Records and Incomplete are the server's counts for the selected
// academic year; Events counts that year's events; Corrections counts every
// correction made so far.
export function RecordsOverview({
  total,
  incomplete,
  events,
  corrections,
  loading,
}: {
  total: number | undefined
  incomplete: number | undefined
  events: number | undefined
  corrections: number | undefined
  loading: boolean
}) {
  return (
    <section
      aria-label="Overview"
      className="grid grid-cols-2 gap-3 sm:gap-4 2xl:grid-cols-4"
    >
      <SummaryCard
        title="Total Records"
        value={total}
        loading={loading}
        description="Attendance records in the selected academic year"
        icon={ClipboardList}
      />
      <SummaryCard
        title="Awaiting Time-Out"
        value={incomplete}
        loading={loading}
        description="Checked in, no time-out recorded yet"
        icon={TriangleAlert}
      />
      <SummaryCard
        title="Events"
        value={events}
        loading={loading}
        description="Events in the selected academic year"
        icon={CalendarDays}
      />
      <SummaryCard
        title="Corrections"
        value={corrections}
        loading={loading}
        description="Attendance corrections made so far"
        icon={ClipboardCheck}
      />
    </section>
  )
}
