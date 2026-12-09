import { useInfiniteQuery, useQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import {
  AlertCircle,
  ClipboardList,
  Download,
  History,
  Loader2,
} from "lucide-react"
import { useState } from "react"
import { toast } from "sonner"
import {
  type AttendancePublic,
  AttendanceService,
  type EventPublic,
  EventsService,
} from "@/client"
import { attendanceColumns } from "@/components/Attendance/columns"
import { attendanceSelection } from "@/components/Attendance/selection"
import { DataTable } from "@/components/Common/DataTable"
import { ErrorState, LoadingState } from "@/components/Common/FeedbackState"
import { Button } from "@/components/ui/button"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { useAcademicYear } from "@/context/AcademicYearContext"
import { errorMessage } from "@/lib/errorMessage"

const PAGE_SIZE = 100

export function RecordsWorkspace({
  mode = "records",
}: {
  mode?: "records" | "history" | "incomplete" | "export"
}) {
  const [eventId, setEventId] = useState<string>("all")
  const { activeAcademicYear } = useAcademicYear()
  const academicYearId = activeAcademicYear?.id

  const eventsQuery = useQuery({
    queryKey: ["records-events", academicYearId],
    queryFn: async () => {
      if (!academicYearId) return []
      const firstPage = await EventsService.readEvents({
        query: {
          skip: 0,
          limit: PAGE_SIZE,
          academic_year_id: academicYearId,
        },
      })
      const events = [...firstPage.data.data]
      const remainingOffsets = Array.from(
        {
          length: Math.ceil(
            Math.max(0, firstPage.data.count - PAGE_SIZE) / PAGE_SIZE,
          ),
        },
        (_, index) => (index + 1) * PAGE_SIZE,
      )

      // Fetch a small batch of pages concurrently to avoid a long serial wait
      // on slower mobile connections without flooding the API.
      const batchSize = 4
      for (let index = 0; index < remainingOffsets.length; index += batchSize) {
        const batchOffsets = remainingOffsets.slice(index, index + batchSize)
        const pages = await Promise.all(
          batchOffsets.map((skip) =>
            EventsService.readEvents({
              query: {
                skip,
                limit: PAGE_SIZE,
                academic_year_id: academicYearId,
              },
            }),
          ),
        )
        for (const page of pages) events.push(...page.data.data)
      }
      return events
    },
    enabled: Boolean(academicYearId),
  })

  const attendanceQuery = useInfiniteQuery({
    queryKey: ["records-attendance", eventId, academicYearId, mode],
    initialPageParam: 0,
    queryFn: async ({ pageParam }) => {
      if (!academicYearId) {
        return { data: [] as AttendancePublic[], count: 0 }
      }
      const response = await AttendanceService.readAttendances({
        query: {
          skip: pageParam,
          limit: PAGE_SIZE,
          academic_year_id: academicYearId,
          incomplete_only: mode === "incomplete",
          ...(eventId === "all" ? {} : { event_id: eventId }),
        },
      })
      return response.data
    },
    getNextPageParam: (lastPage, pages) => {
      const loadedCount = pages.reduce(
        (total, page) => total + page.data.length,
        0,
      )
      return loadedCount < lastPage.count ? loadedCount : undefined
    },
    enabled: Boolean(academicYearId),
  })

  const events: EventPublic[] = eventsQuery.data ?? []
  const allAttendance: AttendancePublic[] =
    attendanceQuery.data?.pages.flatMap((page) => page.data) ?? []
  const attendancePages = attendanceQuery.data?.pages ?? []
  const totalAttendance =
    attendancePages.length > 0
      ? attendancePages[attendancePages.length - 1].count
      : 0
  const attendance = allAttendance
  const selectedEvent = events.find((event) => event.id === eventId)

  async function exportAttendance() {
    try {
      const response = await AttendanceService.exportAttendances({
        query: {
          event_id: eventId !== "all" ? eventId : undefined,
          academic_year_id: academicYearId || undefined,
        },
        responseType: "blob",
      } as Parameters<typeof AttendanceService.exportAttendances>[0])
      const blob = response.data as unknown as Blob
      if (!blob.size) {
        toast.info("No attendance data to export")
        return
      }
      const url = URL.createObjectURL(blob)
      const anchor = document.createElement("a")
      anchor.href = url
      anchor.download = `attendance_${selectedEvent?.event_name?.replace(/\s+/g, "_").toLowerCase() || "all"}.csv`
      document.body.appendChild(anchor)
      anchor.click()
      anchor.remove()
      URL.revokeObjectURL(url)
      toast.success("Attendance exported successfully")
    } catch (error) {
      toast.error(errorMessage(error, "Failed to export attendance"))
    }
  }

  const title =
    mode === "history"
      ? "Attendance History"
      : mode === "incomplete"
        ? "Incomplete Attendance"
        : mode === "export"
          ? "Export / Print"
          : "Attendance Records"

  const queryFailed = eventsQuery.isError || attendanceQuery.isError
  const retryQueries = () => {
    if (eventsQuery.isError) void eventsQuery.refetch()
    if (attendanceQuery.isError) void attendanceQuery.refetch()
  }

  const listState = queryFailed ? (
    <ErrorState
      title="Unable to load attendance records."
      description="Check your connection and account permissions, then try again."
      onRetry={retryQueries}
    />
  ) : attendanceQuery.isLoading || eventsQuery.isLoading ? (
    <LoadingState title="Loading attendance records…" />
  ) : undefined

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
            {title}
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" asChild>
            <Link to="/records/history">
              <History />
              History
            </Link>
          </Button>
          <Button variant="outline" asChild>
            <Link to="/records/incomplete">
              <AlertCircle />
              Incomplete
            </Link>
          </Button>
          <Button
            onClick={exportAttendance}
            disabled={attendanceQuery.isLoading || !academicYearId}
          >
            <Download />
            Export
          </Button>
        </div>
      </div>
      <DataTable
        columns={attendanceColumns}
        data={listState ? [] : attendance}
        selection={attendanceSelection}
        title="Attendance list"
        description={
          mode === "incomplete"
            ? "Attendance records that are still incomplete."
            : "Attendance for the selected academic year and event."
        }
        icon={ClipboardList}
        filters={
          <div className="flex flex-col gap-2 sm:flex-row sm:flex-nowrap sm:items-center">
            <Select value={eventId} onValueChange={setEventId}>
              <SelectTrigger
                aria-label="Event"
                className="w-full data-[size=default]:h-11 sm:w-72"
              >
                <SelectValue placeholder="All events" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All events</SelectItem>
                {events.map((event) => (
                  <SelectItem key={event.id} value={event.id}>
                    {event.event_name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        }
        state={listState}
        emptyTitle="No attendance records"
        emptyDescription="There are no records matching the selected view."
      />
      {listState ||
      (attendance.length === 0 && !attendanceQuery.hasNextPage) ? null : (
        <div className="flex flex-col items-center justify-between gap-3 sm:flex-row">
          <p className="text-sm text-muted-foreground">
            Loaded {allAttendance.length.toLocaleString()} of{" "}
            {totalAttendance.toLocaleString()} attendance records
            {mode === "incomplete"
              ? `. ${attendance.length.toLocaleString()} loaded records match the incomplete view.`
              : "."}
          </p>
          {attendanceQuery.hasNextPage && (
            <Button
              variant="outline"
              onClick={() => void attendanceQuery.fetchNextPage()}
              disabled={attendanceQuery.isFetchingNextPage}
            >
              {attendanceQuery.isFetchingNextPage ? (
                <>
                  <Loader2 className="animate-spin" />
                  Loading more…
                </>
              ) : (
                "Load more records"
              )}
            </Button>
          )}
        </div>
      )}
    </div>
  )
}
