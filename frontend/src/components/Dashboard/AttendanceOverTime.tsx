import { useQuery } from "@tanstack/react-query"
import { BarChart3, ChevronDown } from "lucide-react"
import { type CSSProperties, useEffect, useRef, useState } from "react"

import { AttendanceSessionsService, EventsService } from "@/client"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Skeleton } from "@/components/ui/skeleton"
import { useAcademicYear } from "@/context/AcademicYearContext"
import { statCycle, statTones } from "@/lib/statTones"
import { useDashboardAttendance } from "./useDashboardAttendance"

// "Over time" card, copied from the BMIRMS Dashboard (period select, three stat
// tiles, bar chart, hidden table for screen readers). BMIRMS asks its API for
// the series; EAT's API has no such route, so the bars are counted here from the
// newest attendance records of the selected academic year (time in, or the
// record's creation time when there is none).

type Period = "week" | "month" | "year" | "event"

const periods: { value: Period; label: string; short?: string }[] = [
  { value: "week", label: "Week" },
  { value: "month", label: "Month" },
  { value: "year", label: "Academic year", short: "Year" },
  { value: "event", label: "Event" },
]

type Bar = { key: string; count: number; label: string; fullLabel: string }

const pad = (value: number) => String(value).padStart(2, "0")
const dayKey = (date: Date) =>
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
const monthKey = (date: Date) =>
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}`
const fmt = (value: number, digits = 0) =>
  value.toLocaleString(undefined, { maximumFractionDigits: digits })
const formatDate = (date: Date, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat(undefined, options).format(date)

// Round the chart's top value up to a "nice" number and build the y-axis ticks
// (0, step, 2*step, ...) so gridlines land on readable whole counts.
function niceScale(max: number) {
  const rough = Math.max(1, max) / 4
  const power = 10 ** Math.floor(Math.log10(rough))
  const fraction = rough / power
  const unit = fraction <= 1 ? 1 : fraction <= 2 ? 2 : fraction <= 5 ? 5 : 10
  const step = Math.max(1, unit * power)
  const top = Math.max(step, Math.ceil(max / step) * step)
  const ticks: number[] = []
  for (let value = 0; value <= top; value += step) ticks.push(value)
  return { top, ticks }
}

// One bar for every hour from the first to the last arrival of one event.
function buildHourBars(moments: Date[]): Bar[] {
  if (moments.length === 0) return []
  const counts = new Map<number, number>()
  for (const moment of moments) {
    counts.set(moment.getHours(), (counts.get(moment.getHours()) ?? 0) + 1)
  }
  const hours = [...counts.keys()]
  const first = Math.min(...hours)
  const last = Math.max(...hours)
  return Array.from({ length: last - first + 1 }, (_, index) => {
    const hour = first + index
    const label = formatDate(new Date(2000, 0, 1, hour), { hour: "numeric" })
    return {
      key: String(hour),
      count: counts.get(hour) ?? 0,
      label,
      fullLabel: label,
    }
  })
}

function buildBars(period: Period, moments: Date[]): Bar[] {
  const today = new Date()
  if (period === "year") {
    const counts = new Map<string, number>()
    for (const moment of moments) {
      counts.set(monthKey(moment), (counts.get(monthKey(moment)) ?? 0) + 1)
    }
    // One bar for every month from the first record to now, empty ones too.
    const first = moments.reduce<Date>(
      (oldest, moment) => (moment < oldest ? moment : oldest),
      today,
    )
    const bars: Bar[] = []
    const cursor = new Date(first.getFullYear(), first.getMonth(), 1)
    const last = new Date(today.getFullYear(), today.getMonth(), 1)
    while (cursor <= last) {
      const key = monthKey(cursor)
      bars.push({
        key,
        count: counts.get(key) ?? 0,
        label: formatDate(cursor, { month: "short" }),
        fullLabel: formatDate(cursor, { month: "short", year: "numeric" }),
      })
      cursor.setMonth(cursor.getMonth() + 1)
    }
    return bars
  }

  const counts = new Map<string, number>()
  for (const moment of moments) {
    counts.set(dayKey(moment), (counts.get(dayKey(moment)) ?? 0) + 1)
  }
  // This week: Sunday to Saturday. This month: day 1 to the last day.
  const start =
    period === "week"
      ? new Date(
          today.getFullYear(),
          today.getMonth(),
          today.getDate() - today.getDay(),
        )
      : new Date(today.getFullYear(), today.getMonth(), 1)
  const length =
    period === "week"
      ? 7
      : new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate()
  return Array.from({ length }, (_, index) => {
    const date = new Date(
      start.getFullYear(),
      start.getMonth(),
      start.getDate() + index,
    )
    const key = dayKey(date)
    return {
      key,
      count: counts.get(key) ?? 0,
      label:
        period === "week"
          ? formatDate(date, { weekday: "short" })
          : String(date.getDate()),
      fullLabel: formatDate(date, {
        weekday: "short",
        month: "short",
        day: "numeric",
      }),
    }
  })
}

// Placeholder that keeps the chart's height while the records load.
function ChartSkeleton({ compact }: { compact: boolean }) {
  const heights = ["h-1/3", "h-1/2", "h-2/3", "h-2/5", "h-3/4", "h-1/2"]
  return (
    <div
      className={`mt-5 flex flex-1 items-end gap-3 border-b px-2 pt-6 ${compact ? "min-h-[12rem]" : "min-h-[14.5rem]"}`}
      aria-hidden="true"
    >
      {heights.map((height, index) => (
        <Skeleton key={index} className={`w-full max-w-10 ${height}`} />
      ))}
    </div>
  )
}

// Phone: a short one-line label, the number, and for the busiest period its
// name in a small line, so the three tiles read the same. From sm: as before.
function OverTimeStat({
  label,
  shortLabel,
  value,
  phoneValue,
  note,
}: {
  label: string
  shortLabel: string
  value: string
  phoneValue?: string
  note?: string
}) {
  return (
    <div className="grid min-w-0 grid-rows-[1fr_auto_1fr] justify-items-center rounded-lg border bg-muted/40 px-2 py-2.5 text-center sm:block sm:px-3 sm:py-2.5 sm:text-left">
      <p className="self-start text-xs font-semibold leading-tight text-muted-foreground sm:truncate">
        <span className="sm:hidden" aria-hidden="true">
          {shortLabel}
        </span>
        <span className="sr-only sm:not-sr-only">{label}</span>
      </p>
      <p className="stat-figure text-2xl leading-none sm:mt-1.5 sm:truncate sm:leading-tight">
        <span className="sm:hidden" aria-hidden="true">
          {phoneValue ?? value}
        </span>
        <span className="sr-only sm:not-sr-only">{value}</span>
      </p>
      {note ? (
        <p
          className="mt-1 max-w-full self-start truncate text-[11px] leading-tight text-muted-foreground sm:hidden"
          aria-hidden="true"
        >
          {note}
        </p>
      ) : null}
    </div>
  )
}

export function AttendanceOverTime() {
  const [period, setPeriod] = useState<Period>("year")
  const query = useDashboardAttendance()

  const records = query.data?.data ?? []
  const moments = records
    .map((record) => new Date(record.time_in ?? record.created_at ?? ""))
    .filter((date) => !Number.isNaN(date.getTime()))
  const { activeAcademicYear } = useAcademicYear()
  const byEvent = period === "event"
  // Opening the Event menu only lists the events; the view changes on a pick.
  const [eventMenuOpen, setEventMenuOpen] = useState(false)
  const eventsQuery = useQuery({
    queryKey: ["dashboard", "attendance-by-event", activeAcademicYear?.id],
    queryFn: async () => {
      const [events, sessions] = await Promise.all([
        EventsService.readEvents({
          query: { academic_year_id: activeAcademicYear?.id, limit: 100 },
        }),
        AttendanceSessionsService.sessionsReadAttendanceSessions({
          query: { limit: 1000 },
        }),
      ])
      return { events: events.data.data, sessions: sessions.data.data }
    },
    enabled: (byEvent || eventMenuOpen) && Boolean(activeAcademicYear),
  })
  const eventRows = [...(eventsQuery.data?.events ?? [])].sort((x, y) =>
    y.event_date.localeCompare(x.event_date),
  )
  const [pickedEventId, setPickedEventId] = useState("")
  const eventId = eventRows.some((row) => row.id === pickedEventId)
    ? pickedEventId
    : (eventRows[0]?.id ?? "")
  const pickedEventValid = eventRows.some((row) => row.id === pickedEventId)
  const eventSessions = new Set(
    (eventsQuery.data?.sessions ?? [])
      .filter((row) => row.event_id === eventId)
      .map((row) => row.id),
  )
  const eventMoments = records
    .filter((record) => eventSessions.has(record.attendance_session_id))
    .map((record) => new Date(record.time_in ?? record.created_at ?? ""))
    .filter((date) => !Number.isNaN(date.getTime()))
  const bars = byEvent
    ? buildHourBars(eventMoments)
    : buildBars(period, moments)
  const total = bars.reduce((sum, item) => sum + item.count, 0)
  const average = bars.length > 0 ? total / bars.length : 0
  const peak = bars.reduce<Bar | null>(
    (best, item) => (best === null || item.count > best.count ? item : best),
    null,
  )
  const { top: chartTop, ticks: chartTicks } = niceScale(
    Math.max(0, ...bars.map((item) => item.count)),
  )
  const byMonth = period === "year"
  const unit = byEvent ? "hour" : byMonth ? "month" : "day"
  const hasData = bars.length > 0 && total > 0
  const loadedAll =
    query.data === undefined || (query.data.count ?? 0) <= records.length

  // A long range scrolls sideways inside the card; start at the newest bar.
  const plotScroller = useRef<HTMLDivElement>(null)
  // biome-ignore lint/correctness/useExhaustiveDependencies: run again when the range changes
  useEffect(() => {
    const box = plotScroller.current
    if (box) box.scrollLeft = box.scrollWidth
  }, [bars.length, period])

  return (
    <article className="flex min-w-0 flex-col card-hover rounded-xl border bg-card p-4 shadow-sm sm:p-5">
      <div className="flex flex-wrap items-center gap-3 sm:flex-nowrap">
        <div className="shrink-0 rounded-lg bg-brand/10 p-2.5 text-brand">
          <BarChart3 className="size-5" aria-hidden="true" />
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="font-semibold tracking-tight">Attendance Over Time</h2>
          <p className="mt-1 hidden text-sm text-muted-foreground sm:block">
            {byEvent
              ? "Attendance records per hour for the chosen event."
              : byMonth
                ? "Attendance records per month in the selected academic year."
                : period === "week"
                  ? "Attendance records per day, Sunday to Saturday."
                  : "Attendance records per day this month."}
          </p>
        </div>
        <fieldset className="m-0 grid w-full min-w-0 shrink-0 grid-cols-4 gap-1 self-start rounded-lg border bg-muted/40 p-1 sm:flex sm:w-fit sm:flex-wrap">
          <legend className="sr-only">Period</legend>
          {periods.map((item) => {
            const className = `inline-flex min-h-9 items-center justify-center gap-1 whitespace-nowrap rounded-md px-1 text-xs font-medium transition-colors sm:flex-none sm:px-3 sm:text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${period === item.value ? "bg-primary text-primary-foreground shadow-sm" : "text-muted-foreground hover:bg-background hover:text-foreground"}`
            // "Event" is a dropdown: opening it only lists the events; the chart
            // changes once one of them is chosen.
            if (item.value === "event") {
              return (
                <DropdownMenu key={item.value} onOpenChange={setEventMenuOpen}>
                  <DropdownMenuTrigger
                    aria-pressed={period === item.value}
                    className={className}
                  >
                    {item.label}
                    <ChevronDown
                      className="size-3.5 sm:size-4"
                      aria-hidden="true"
                    />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent
                    align="end"
                    className="max-h-72 max-w-80 overflow-y-auto"
                  >
                    {eventRows.length === 0 ? (
                      <DropdownMenuLabel>No events</DropdownMenuLabel>
                    ) : (
                      <DropdownMenuRadioGroup
                        value={pickedEventValid ? pickedEventId : ""}
                        onValueChange={(value) => {
                          setPickedEventId(value)
                          setPeriod("event")
                        }}
                      >
                        {eventRows.map((row) => (
                          <DropdownMenuRadioItem key={row.id} value={row.id}>
                            {row.event_name}
                          </DropdownMenuRadioItem>
                        ))}
                      </DropdownMenuRadioGroup>
                    )}
                  </DropdownMenuContent>
                </DropdownMenu>
              )
            }
            return (
              <button
                key={item.value}
                type="button"
                aria-pressed={period === item.value}
                onClick={() => setPeriod(item.value)}
                aria-label={item.short ? item.label : undefined}
                className={className}
              >
                {item.short ? (
                  <>
                    <span className="sm:hidden">{item.short}</span>
                    <span className="hidden sm:inline">{item.label}</span>
                  </>
                ) : (
                  item.label
                )}
              </button>
            )
          })}
        </fieldset>
      </div>

      {/* The name line (mt-4 + 1.5rem = 2.5rem) is paid for by the chart: its
          minimum height is 2.5rem shorter in this view, so the card keeps its size. */}
      {byEvent ? (
        <p className="mt-4 truncate text-center text-base font-semibold">
          {eventRows.find((row) => row.id === eventId)?.event_name ??
            (eventsQuery.isLoading ? "Loading events…" : "No events")}
        </p>
      ) : null}

      {hasData && peak ? (
        <dl className="mt-4 grid grid-cols-3 gap-2">
          <OverTimeStat
            label="Total records"
            shortLabel="Total"
            value={fmt(total)}
          />
          <OverTimeStat
            label={`Average per ${unit}`}
            shortLabel="Average"
            value={fmt(average, 1)}
            note={`per ${unit}`}
          />
          <OverTimeStat
            label={`Busiest ${unit}`}
            shortLabel="Busiest"
            value={`${peak.fullLabel} · ${fmt(peak.count)}`}
            phoneValue={fmt(peak.count)}
            note={peak.fullLabel}
          />
        </dl>
      ) : null}

      {query.isLoading || (byEvent && eventsQuery.isLoading) ? (
        <ChartSkeleton compact={byEvent} />
      ) : null}

      {query.isError || (byEvent && eventsQuery.isError) ? (
        <p className="mt-5 text-sm text-muted-foreground">
          Unable to load attendance records.
        </p>
      ) : null}

      {query.data && !hasData && !(byEvent && eventsQuery.isLoading) ? (
        <div
          className={`mt-5 flex flex-1 flex-col items-center justify-center gap-2 rounded-lg border border-dashed text-center ${byEvent ? "min-h-[10.5rem]" : "min-h-52"}`}
        >
          <BarChart3
            className="size-6 text-muted-foreground"
            aria-hidden="true"
          />
          <p className="text-sm text-muted-foreground">
            No attendance recorded in this period.
          </p>
        </div>
      ) : null}

      {hasData ? (
        <>
          <div className="mt-5 flex flex-1 gap-2">
            {/* y-axis labels; pb-7 matches the label row below the plot */}
            <div
              className="flex w-8 shrink-0 flex-col pt-6 pb-7"
              aria-hidden="true"
            >
              <div className="relative flex-1">
                {chartTicks.map((tick) => (
                  <span
                    key={tick}
                    className="absolute right-0 translate-y-1/2 text-xs tabular-nums leading-none text-muted-foreground"
                    style={{ bottom: `${(tick / chartTop) * 100}%` }}
                  >
                    {fmt(tick)}
                  </span>
                ))}
              </div>
            </div>

            {/* plot area: scrolls sideways when the range is long */}
            <div
              ref={plotScroller}
              className="flex min-w-0 flex-1 flex-col overflow-x-auto pb-1"
              aria-hidden="true"
            >
              <div
                className="flex flex-1 flex-col"
                style={{ minWidth: `${bars.length * 40}px` }}
              >
                <div
                  className={`relative flex-1 ${byEvent ? "min-h-[12rem]" : "min-h-[14.5rem]"}`}
                >
                  <div className="absolute inset-x-0 top-6 bottom-0">
                    {chartTicks.map((tick) => (
                      <div
                        key={tick}
                        className={`absolute inset-x-0 border-t ${tick === 0 ? "border-border" : "border-dashed border-border/70"}`}
                        style={{ bottom: `${(tick / chartTop) * 100}%` }}
                      />
                    ))}
                    <div className="absolute inset-0 flex items-end gap-2 sm:gap-3">
                      {bars.map((item, index) => (
                        <div
                          key={`${period}-${item.key}`}
                          title={`${item.fullLabel}: ${fmt(item.count)}`}
                          className="group relative flex h-full flex-1 items-end justify-center"
                        >
                          <div
                            className={`bar-rise relative w-full max-w-10 rounded-t-md transition-opacity group-hover:opacity-70 ${statTones[statCycle[index % statCycle.length]].bg}`}
                            style={
                              {
                                height: `${(item.count / chartTop) * 100}%`,
                                minHeight: item.count > 0 ? "4px" : "0",
                                "--bar-delay": `${index * 60}ms`,
                              } as CSSProperties
                            }
                          >
                            <span className="absolute -top-5 left-1/2 -translate-x-1/2 text-xs tabular-nums text-muted-foreground transition-colors group-hover:text-foreground">
                              {fmt(item.count)}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
                <div className="mt-2 flex gap-2 sm:gap-3">
                  {bars.map((item) => (
                    <span
                      key={item.key}
                      title={item.fullLabel}
                      className="flex-1 truncate text-center text-xs text-muted-foreground"
                    >
                      {item.label}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* The chart above is visual only; this table carries the same data. */}
          <div className="sr-only">
            <table>
              <caption>Attendance Over Time</caption>
              <thead>
                <tr>
                  <th scope="col">
                    {byEvent ? "Hour" : byMonth ? "Month" : "Day"}
                  </th>
                  <th scope="col">Attendance records</th>
                </tr>
              </thead>
              <tbody>
                {bars.map((item) => (
                  <tr key={item.key}>
                    <th scope="row">{item.fullLabel}</th>
                    <td>{fmt(item.count)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      ) : null}

      <p className="mt-4 border-t pt-3 text-xs text-muted-foreground">
        {loadedAll
          ? "Counted from every attendance record of the selected academic year."
          : `Based on the newest ${fmt(records.length)} of ${fmt(query.data?.count ?? 0)} attendance records.`}
      </p>
    </article>
  )
}
