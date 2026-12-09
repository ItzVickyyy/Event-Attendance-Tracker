import { useQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import {
  Activity,
  CalendarClock,
  CalendarDays,
  ChevronRight,
  ClipboardList,
  RefreshCw,
  ScanLine,
  Zap,
} from "lucide-react"
import { type ReactNode, useEffect, useState } from "react"

import type { EventPublic } from "@/client"
import { AnimatedNumber } from "@/components/Common/AnimatedNumber"
import { statusTone } from "@/components/Common/statusStyles"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { useAcademicYear } from "@/context/AcademicYearContext"
import { getPendingScans } from "@/data"
import { setupSyncStatusListener } from "@/data/sync"
import useAuth from "@/hooks/useAuth"

import { AttendanceByMethod } from "./AttendanceByMethod"
import { AttendanceOverTime } from "./AttendanceOverTime"
import { PopulationOverview } from "./PopulationOverview"

function formatEventDate(value: string) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date)
}

function useSyncStatus() {
  const [online, setOnline] = useState(() => navigator.onLine)
  const [pendingCount, setPendingCount] = useState<number | undefined>()
  const [syncing, setSyncing] = useState(false)

  useEffect(() => {
    const reload = () =>
      void getPendingScans()
        .then((scans) => setPendingCount(scans.length))
        .catch(() => setPendingCount(0))
    const onOnline = () => {
      setOnline(true)
      reload()
    }
    const onOffline = () => setOnline(false)
    const unsubscribe = setupSyncStatusListener({
      onSyncStart: () => setSyncing(true),
      onSyncEnd: () => {
        setSyncing(false)
        reload()
      },
    })
    window.addEventListener("online", onOnline)
    window.addEventListener("offline", onOffline)
    reload()
    return () => {
      window.removeEventListener("online", onOnline)
      window.removeEventListener("offline", onOffline)
      unsubscribe()
    }
  }, [])

  return { online, pendingCount, syncing }
}

// Copied from BMIRMS `routes/_layout/index.tsx`: stat card with an icon tile.
function SummaryCard({
  title,
  value,
  loading,
  description,
  icon: Icon,
}: {
  title: string
  value: number | undefined
  loading: boolean
  description: string
  icon: typeof Activity
}) {
  return (
    <article className="card-hover rounded-xl border bg-card p-3 shadow-sm sm:p-5">
      {/* Phone: the label across the top; below it the icon tile at the left and
          the number centred beside it. From sm: label and number at the left,
          icon tile at the top right. */}
      <div className="grid grid-cols-[auto_1fr] items-center gap-x-3 gap-y-2 sm:grid-cols-[1fr_auto] sm:items-start sm:gap-y-3">
        <p className="col-span-2 text-sm leading-tight font-medium text-muted-foreground sm:col-span-1 sm:col-start-1 sm:row-start-1 sm:text-base sm:font-semibold sm:tracking-tight sm:text-foreground">
          {title}
        </p>
        <div className="col-start-1 row-start-2 shrink-0 rounded-lg bg-brand/10 p-2 text-brand sm:col-start-2 sm:row-span-2 sm:row-start-1 sm:self-start sm:p-2.5">
          <Icon className="size-5" aria-hidden="true" />
        </div>
        <p className="stat-figure col-start-2 row-start-2 justify-self-center text-center text-3xl sm:col-start-1 sm:justify-self-start sm:text-left 2xl:text-4xl">
          {value !== undefined ? (
            <AnimatedNumber value={value} />
          ) : loading ? (
            <Skeleton className="h-8 w-16 2xl:h-9" />
          ) : (
            "–"
          )}
        </p>
      </div>
      <p className="mt-3 hidden text-sm text-muted-foreground sm:block">
        {description}
      </p>
    </article>
  )
}

function SectionHeading({
  title,
  description,
}: {
  title: string
  description?: string
}) {
  return (
    <div>
      <h2 className="font-semibold tracking-tight">{title}</h2>
      {description ? (
        <p className="mt-1 hidden text-sm text-muted-foreground sm:block">
          {description}
        </p>
      ) : null}
    </div>
  )
}

// Placeholders that keep the shape of each card while the numbers load.
function RowsSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div className="divide-y" aria-hidden="true">
      {Array.from({ length: rows }, (_, index) => (
        <div
          // Identical placeholders; their order never changes.
          key={index}
          className="flex items-center justify-between gap-4 py-3"
        >
          <div className="min-w-0 flex-1 space-y-2">
            <Skeleton className="h-3.5 w-2/3" />
            <Skeleton className="h-3 w-1/3" />
          </div>
          <Skeleton className="h-6 w-20 shrink-0" />
        </div>
      ))}
    </div>
  )
}

// The inside of a quick action tile; the caller supplies the `Link`.
function QuickActionBody({
  icon: Icon,
  title,
  description,
}: {
  icon: typeof Activity
  title: string
  description: string
}): ReactNode {
  return (
    <>
      <span className="action-chip shrink-0 rounded-md p-1.5">
        <Icon className="size-4 sm:size-5" aria-hidden="true" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="action-title block font-semibold leading-5">
          {title}
        </span>
        <span className="action-desc hidden text-sm leading-5 sm:block">
          {description}
        </span>
      </span>
      <ChevronRight
        className="action-arrow size-4 shrink-0 sm:size-5"
        aria-hidden="true"
      />
    </>
  )
}

const quickActionClass =
  "action-card group flex min-h-14 items-center gap-2 rounded-lg border px-2.5 py-2 sm:gap-3 sm:px-3"

export function OperationalDashboard() {
  const { activeAcademicYear } = useAcademicYear()
  const { user } = useAuth()
  const sync = useSyncStatus()
  // The section registry (source of the population figures) is open to
  // administrators only; other roles do not get that card.
  const canSeePopulation =
    Boolean(user?.is_superuser) ||
    user?.role === "super_admin" ||
    user?.role === "admin"
  const eventsQuery = useQuery({
    queryKey: ["dashboard", "events", activeAcademicYear?.id],
    queryFn: async () => {
      const token = localStorage.getItem("access_token")
      const query = activeAcademicYear?.id
        ? `&academic_year_id=${encodeURIComponent(activeAcademicYear.id)}`
        : ""
      const response = await fetch(
        `${import.meta.env.VITE_API_URL ?? ""}/api/v1/events/?skip=0&limit=100${query}`,
        { headers: token ? { Authorization: `Bearer ${token}` } : {} },
      )
      if (!response.ok) throw new Error("Unable to load events")
      return response.json()
    },
    enabled: Boolean(activeAcademicYear),
  })
  const attendanceQuery = useQuery({
    queryKey: ["dashboard", "attendance", activeAcademicYear?.id],
    queryFn: async () => {
      const token = localStorage.getItem("access_token")
      const response = await fetch(
        `${import.meta.env.VITE_API_URL ?? ""}/api/v1/attendance/?skip=0&limit=1&academic_year_id=${encodeURIComponent(activeAcademicYear!.id)}`,
        { headers: token ? { Authorization: `Bearer ${token}` } : {} },
      )
      if (!response.ok) throw new Error("Unable to load attendance")
      return response.json()
    },
    enabled: Boolean(activeAcademicYear),
  })

  const events: EventPublic[] = eventsQuery.data?.data ?? []
  const recentEvents = [...events]
    .sort(
      (a, b) =>
        new Date(b.event_date).getTime() - new Date(a.event_date).getTime(),
    )
    .slice(0, 5)
  const openEvents = eventsQuery.data
    ? events.filter((event) => event.status === "open").length
    : undefined

  return (
    <div className="stagger-in flex flex-col gap-4 sm:gap-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">
            Dashboard
          </h1>
        </div>
        <Button
          asChild
          variant="cta"
          size="cta"
          className="icon-react icon-spin hidden sm:inline-flex sm:w-auto"
        >
          <Link to="/scanner" search={{ event_id: undefined }}>
            <ScanLine aria-hidden="true" />
            Start scanning
          </Link>
        </Button>
      </div>

      <section
        aria-label="Overview"
        className="grid grid-cols-2 gap-3 sm:gap-4 2xl:grid-cols-4"
      >
        <SummaryCard
          title="Events"
          value={eventsQuery.data ? (eventsQuery.data.count ?? 0) : undefined}
          loading={eventsQuery.isLoading}
          description="Events available to your account"
          icon={CalendarDays}
        />
        <SummaryCard
          title="Attendance Records"
          value={
            attendanceQuery.data ? (attendanceQuery.data.count ?? 0) : undefined
          }
          loading={attendanceQuery.isLoading}
          description="Records available from the attendance service"
          icon={Activity}
        />
        <SummaryCard
          title="Open Events"
          value={openEvents}
          loading={eventsQuery.isLoading}
          description="Events open for attendance right now"
          icon={CalendarClock}
        />
        <SummaryCard
          title="Pending Scans"
          value={sync.pendingCount}
          loading={false}
          description="Scans on this device waiting to sync"
          icon={RefreshCw}
        />
      </section>

      <section aria-label="Quick actions">
        {/* Phone: no card around the tiles, a brand-colour heading with a bolt. */}
        <article className="card-hover rounded-xl sm:border sm:bg-card sm:p-5 sm:shadow-sm">
          <h2 className="flex items-center gap-2 font-semibold tracking-tight text-brand sm:text-foreground">
            <Zap className="size-4 sm:hidden" aria-hidden="true" />
            Quick actions
          </h2>
          <div className="mt-3 grid grid-cols-2 gap-2.5 sm:gap-3 2xl:grid-cols-4">
            <Link
              to="/scanner"
              search={{ event_id: undefined }}
              className={quickActionClass}
            >
              <QuickActionBody
                icon={ScanLine}
                title="Scanner"
                description="Scan NFC cards or QR codes"
              />
            </Link>
            <Link to="/events" className={quickActionClass}>
              <QuickActionBody
                icon={CalendarDays}
                title="Events"
                description="Create and manage events"
              />
            </Link>
            <Link to="/records" className={quickActionClass}>
              <QuickActionBody
                icon={ClipboardList}
                title="Records"
                description="Review and export attendance"
              />
            </Link>
            <Link to="/activity-log" className={quickActionClass}>
              <QuickActionBody
                icon={Activity}
                title="Activity Log"
                description="See recent account activity"
              />
            </Link>
          </div>
        </article>
      </section>

      <section
        aria-label="Attendance"
        className="grid min-w-0 gap-4 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]"
      >
        <AttendanceOverTime />
        <AttendanceByMethod />
      </section>

      {canSeePopulation ? <PopulationOverview /> : null}

      {/* minmax(0, ...) and min-w-0 keep a long event name from stretching the grid. */}
      <section className="grid min-w-0 gap-4 xl:grid-cols-2">
        <article className="min-w-0 card-hover rounded-xl border bg-card p-4 shadow-sm sm:p-5">
          <div className="flex items-center gap-3">
            <div className="rounded-lg bg-brand/10 p-2.5 text-brand">
              <CalendarDays className="size-5" aria-hidden="true" />
            </div>
            <SectionHeading
              title="Recent Event Overview"
              description="Recent events from the existing event service."
            />
          </div>
          {eventsQuery.isLoading ? (
            <div className="mt-4">
              <RowsSkeleton rows={4} />
            </div>
          ) : null}
          <div className="mt-4 divide-y">
            {recentEvents.map((event) => (
              <Link
                key={event.id}
                to="/events/$eventId"
                params={{ eventId: event.id }}
                className="flex flex-col gap-2 py-3 transition-colors hover:bg-muted/50 sm:flex-row sm:items-center sm:justify-between"
              >
                <div>
                  <p className="text-sm font-medium">{event.event_name}</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {formatEventDate(event.event_date)}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {event.status && (
                    <Badge
                      variant="outline"
                      className={statusTone(event.status)}
                    >
                      {event.status.replace(/_/g, " ")}
                    </Badge>
                  )}
                  {event.attendance_mode && (
                    <Badge variant="secondary">
                      {event.attendance_mode === "time_in_only"
                        ? "Time-In only"
                        : "Time-In / Time-Out"}
                    </Badge>
                  )}
                </div>
              </Link>
            ))}
            {eventsQuery.isError ? (
              <p className="py-3 text-sm text-destructive">
                Unable to load recent events.
              </p>
            ) : null}
            {!eventsQuery.isLoading &&
            !eventsQuery.isError &&
            recentEvents.length === 0 ? (
              <p className="py-3 text-sm text-muted-foreground">
                No events are available yet.
              </p>
            ) : null}
          </div>
          <Link
            to="/events"
            className="mt-3 inline-flex min-h-11 items-center text-sm font-semibold text-brand hover:underline"
          >
            View Events
          </Link>
        </article>

        <article className="min-w-0 card-hover rounded-xl border bg-card p-4 shadow-sm sm:p-5">
          <div className="flex items-center gap-3">
            <div className="rounded-lg bg-brand/10 p-2.5 text-brand">
              <RefreshCw className="size-5" aria-hidden="true" />
            </div>
            <SectionHeading
              title="Offline / Sync Status"
              description="Connection and scans waiting on this device."
            />
          </div>
          <div className="mt-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-sm">
              <span
                className={`h-2.5 w-2.5 rounded-full ${sync.online ? "bg-green-500" : "bg-amber-500"}`}
              />
              <span>{sync.online ? "Online" : "Offline"}</span>
            </div>
            <Badge
              variant={(sync.pendingCount ?? 0) > 0 ? "secondary" : "outline"}
            >
              {sync.pendingCount ?? 0} pending
            </Badge>
          </div>
          <p className="mt-3 text-sm text-muted-foreground">
            {sync.syncing
              ? "Scanner synchronization is currently in progress."
              : (sync.pendingCount ?? 0) > 0
                ? "Pending scans are managed from the Scanner workspace."
                : "No pending scans are currently queued."}
          </p>
          <Link
            to="/scanner"
            search={{ event_id: undefined }}
            className="mt-3 inline-flex min-h-11 items-center text-sm font-semibold text-brand hover:underline"
          >
            Open Scanner
          </Link>
        </article>
      </section>
    </div>
  )
}
