import { useInfiniteQuery, useQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { AlertCircle, Download, Loader2 } from "lucide-react"
import { useEffect, useState } from "react"
import { toast } from "sonner"
import {
  AcademicRegistryService,
  type AttendancePublic,
  AttendanceService,
  type AttendanceStatus,
  type EventPublic,
  EventsService,
  type ScanMethod,
} from "@/client"
import { attendanceLabel } from "@/components/Attendance/attendanceLabel"
import {
  attendeeColumns,
  attendeeSelection,
  rowFromAttendance,
} from "@/components/Attendance/attendeeTable"
import { DataTable } from "@/components/Common/DataTable"
import { ErrorState, LoadingState } from "@/components/Common/FeedbackState"
import {
  FilterDate,
  FilterSearch,
  FilterSelect,
  ResetFiltersButton,
} from "@/components/Common/FilterControls"
import { TabBand } from "@/components/Common/TabBand"
import {
  CorrectionsTable,
  useCorrections,
} from "@/components/Records/CorrectionsTable"
import { RecordsOverview } from "@/components/Records/RecordsOverview"
import { Button } from "@/components/ui/button"
import { useAcademicYear } from "@/context/AcademicYearContext"
import { errorMessage } from "@/lib/errorMessage"

const PAGE_SIZE = 100
const TAB_KEY = "records-page-tab"

const recordColumns = attendeeColumns({ showEvent: true })
const recordSelection = attendeeSelection({
  showEvent: true,
  csvName: "attendance-records",
})

const STATUS_OPTIONS = [
  { value: "all", label: "All statuses" },
  { value: "present", label: attendanceLabel("present") },
  { value: "time_in_only", label: attendanceLabel("time_in_only") },
  { value: "completed", label: attendanceLabel("completed") },
  { value: "incomplete", label: attendanceLabel("incomplete") },
] as const

const METHOD_OPTIONS = [
  { value: "all", label: "All methods" },
  { value: "nfc", label: "NFC card" },
  { value: "qr", label: "QR code" },
  { value: "manual", label: "Manual search" },
] as const

const TABS = [
  { id: "attendee", label: "Attendee" },
  { id: "corrections", label: "Corrections" },
  { id: "archive", label: "Archive" },
] as const
type Tab = (typeof TABS)[number]["id"]

function readSavedTab(): Tab {
  try {
    const saved = sessionStorage.getItem(TAB_KEY)
    return saved === "corrections" || saved === "archive" ? saved : "attendee"
  } catch {
    return "attendee"
  }
}

export function RecordsWorkspace({
  mode = "records",
}: {
  mode?: "records" | "history" | "incomplete" | "export"
}) {
  const [eventId, setEventId] = useState<string>("all")
  const [searchText, setSearchText] = useState("")
  const [search, setSearch] = useState("")
  const [status, setStatus] = useState("all")
  const [method, setMethod] = useState("all")
  const [sectionId, setSectionId] = useState("all")
  const [day, setDay] = useState("")
  // Ask the server only once typing pauses.
  useEffect(() => {
    const timer = window.setTimeout(() => setSearch(searchText.trim()), 300)
    return () => window.clearTimeout(timer)
  }, [searchText])
  const filtersActive =
    eventId !== "all" ||
    searchText !== "" ||
    status !== "all" ||
    method !== "all" ||
    sectionId !== "all" ||
    day !== ""
  const resetFilters = () => {
    setEventId("all")
    setSearchText("")
    setSearch("")
    setStatus("all")
    setMethod("all")
    setSectionId("all")
    setDay("")
  }
  // The old History page opens on the Archive tab; Awaiting Time-Out always
  // opens on Attendee, whatever tab was last used.
  const [tab, setTab] = useState<Tab>(() =>
    mode === "history"
      ? "archive"
      : mode === "incomplete"
        ? "attendee"
        : readSavedTab(),
  )
  // Attendee and Archive read the same records; Archive keeps only the ones of
  // closed events. `view` is what the records query asks for.
  const view =
    mode === "incomplete" && tab === "attendee" ? "incomplete" : "records"
  const changeTab = (next: Tab) => {
    setTab(next)
    resetFilters()
    try {
      sessionStorage.setItem(TAB_KEY, next)
    } catch {
      // Storage may be unavailable; the tab still changes.
    }
  }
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

  // The Section filter offers the selected academic year's sections.
  const sectionsQuery = useQuery({
    queryKey: ["academicRegistrySections", "records"],
    queryFn: () => AcademicRegistryService.registryReadSections(),
  })
  const sectionOptions = (sectionsQuery.data?.data.data ?? [])
    .filter((section) => section.academic_year_id === academicYearId)
    .map((section) => {
      const prefix = [section.program_code, section.major_code]
        .map((part) => part?.trim() ?? "")
        .filter(Boolean)
        .join(" ")
      const code = section.section_code?.trim() || section.section_name.trim()
      const started = code
        .toLocaleUpperCase()
        .startsWith(prefix.toLocaleUpperCase())
      return {
        value: section.id,
        label: !prefix || started ? code : `${prefix} ${code}`,
      }
    })
    .sort((a, b) =>
      a.label.localeCompare(b.label, undefined, { numeric: true }),
    )

  const attendanceQuery = useInfiniteQuery({
    queryKey: [
      "records-attendance",
      eventId,
      academicYearId,
      view,
      search,
      status,
      method,
      sectionId,
      day,
    ],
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
          incomplete_only: view === "incomplete",
          include_details: true,
          ...(eventId === "all" ? {} : { event_id: eventId }),
          ...(search ? { search } : {}),
          ...(status === "all"
            ? {}
            : { attendance_status: status as AttendanceStatus }),
          ...(method === "all" ? {} : { scan_method: method as ScanMethod }),
          ...(sectionId === "all" ? {} : { section_id: sectionId }),
          ...(day ? { session_date: day } : {}),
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
  const closedEvents = events.filter((event) => event.status === "closed")
  const closedNames = new Set(closedEvents.map((event) => event.event_name))
  const attendance =
    tab === "archive"
      ? allAttendance.filter((row) => closedNames.has(row.event_name ?? ""))
      : allAttendance
  const rows = attendance.map(rowFromAttendance)
  const eventOptions = tab === "archive" ? closedEvents : events
  const selectedEvent = events.find((event) => event.id === eventId)

  async function exportAttendance() {
    try {
      const response = await AttendanceService.exportAttendances({
        query: {
          event_id: eventId !== "all" ? eventId : undefined,
          academic_year_id: academicYearId || undefined,
          // Same Search, Status and Method as the table. The typed text is
          // used directly so a click right after typing is not missed.
          search: searchText.trim() || undefined,
          attendance_status:
            status === "all" ? undefined : (status as AttendanceStatus),
          scan_method: method === "all" ? undefined : (method as ScanMethod),
          section_id: sectionId === "all" ? undefined : sectionId,
          session_date: day || undefined,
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
    mode === "incomplete" && tab === "attendee"
      ? "Attendance Awaiting Time-Out"
      : mode === "export"
        ? "Export / Print"
        : "Attendance Records"

  const overviewQuery = useQuery({
    queryKey: ["records-overview", academicYearId],
    queryFn: async () => {
      const count = async (incomplete: boolean) =>
        (
          await AttendanceService.readAttendances({
            query: {
              skip: 0,
              limit: 1,
              academic_year_id: academicYearId,
              incomplete_only: incomplete,
            },
          })
        ).data.count
      const [total, incomplete] = await Promise.all([count(false), count(true)])
      return { total, incomplete }
    },
    enabled: Boolean(academicYearId),
  })
  const correctionsQuery = useCorrections()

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
          <Button variant="outline" size="cta" asChild>
            <Link
              to="/records/incomplete"
              title="Show only records with no time-out yet"
            >
              <AlertCircle />
              Awaiting time-out
            </Link>
          </Button>
          <Button
            variant="cta"
            size="cta"
            onClick={exportAttendance}
            disabled={
              tab === "corrections" ||
              attendanceQuery.isLoading ||
              !academicYearId
            }
            title={
              tab === "corrections"
                ? "Export is available on the Attendee and Archive tabs"
                : "Export attendance records as CSV"
            }
          >
            <Download />
            Export
          </Button>
        </div>
      </div>
      <RecordsOverview
        total={overviewQuery.data?.total}
        incomplete={overviewQuery.data?.incomplete}
        events={academicYearId ? eventsQuery.data?.length : undefined}
        corrections={correctionsQuery.data?.data.count}
        loading={
          overviewQuery.isLoading ||
          eventsQuery.isLoading ||
          correctionsQuery.isLoading
        }
      />
      <div>
        <TabBand
          label="Records page views"
          tabs={TABS}
          value={tab}
          onChange={changeTab}
        />
        {tab === "corrections" ? (
          <CorrectionsTable />
        ) : (
          <>
            <DataTable
              cardTitle="name"
              columns={recordColumns}
              data={listState ? [] : rows}
              selection={recordSelection}
              filters={
                <div className="grid min-w-0 gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-[2fr_repeat(5,minmax(0,1fr))]">
                  <FilterSearch
                    value={searchText}
                    onChange={setSearchText}
                    placeholder="Name or student number"
                  />
                  <FilterSelect
                    id="records-event"
                    label="Event"
                    value={eventId}
                    onChange={setEventId}
                    options={[
                      { value: "all", label: "All events" },
                      ...eventOptions.map((event) => ({
                        value: event.id,
                        label: event.event_name,
                      })),
                    ]}
                  />
                  <FilterSelect
                    id="records-section"
                    label="Section"
                    value={sectionId}
                    onChange={setSectionId}
                    options={[
                      { value: "all", label: "All sections" },
                      ...sectionOptions,
                    ]}
                  />
                  <FilterDate
                    id="records-date"
                    label="Session date"
                    value={day}
                    onChange={setDay}
                  />
                  <FilterSelect
                    id="records-status"
                    label="Status"
                    value={status}
                    onChange={setStatus}
                    options={STATUS_OPTIONS}
                  />
                  <FilterSelect
                    id="records-method"
                    label="Method"
                    value={method}
                    onChange={setMethod}
                    options={METHOD_OPTIONS}
                  />
                  {filtersActive ? (
                    <div className="flex justify-end sm:col-span-full">
                      <ResetFiltersButton onClick={resetFilters} />
                    </div>
                  ) : null}
                </div>
              }
              state={listState}
              emptyTitle="No attendance records"
              emptyDescription="There are no records matching the selected view."
            />
            {listState || !attendanceQuery.hasNextPage ? null : (
              <div className="mt-4 flex flex-col items-center justify-between gap-3 sm:flex-row">
                <p className="text-sm text-muted-foreground">
                  Loaded {allAttendance.length.toLocaleString()} of{" "}
                  {totalAttendance.toLocaleString()} attendance records
                  {view === "incomplete"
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
          </>
        )}
      </div>
    </div>
  )
}
