import { useInfiniteQuery } from "@tanstack/react-query"
import { ClipboardList, Download, Loader2 } from "lucide-react"
import { toast } from "sonner"
import { type AttendancePublic, AttendanceService } from "@/client"
import {
  attendeeColumns,
  attendeeSelection,
  rowFromAttendance,
} from "@/components/Attendance/attendeeTable"
import { DataTable } from "@/components/Common/DataTable"
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from "@/components/Common/FeedbackState"
import { Button } from "@/components/ui/button"
import { useAcademicYear } from "@/context/AcademicYearContext"
import { errorMessage } from "@/lib/errorMessage"

const PAGE_SIZE = 100

const columns = attendeeColumns({ showEvent: true, showActions: false })
const selection = attendeeSelection({
  showEvent: true,
  csvName: "attendance-records",
})

type AttendancePage = {
  data: AttendancePublic[]
  count: number
}

export function ClassRepresentativeRecordsWorkspace() {
  const { activeAcademicYear } = useAcademicYear()

  const query = useInfiniteQuery({
    queryKey: ["class-representative-records", activeAcademicYear?.id],
    initialPageParam: 0,
    queryFn: async ({ pageParam }): Promise<AttendancePage> => {
      if (!activeAcademicYear) return { data: [], count: 0 }
      const response = await AttendanceService.readAttendances({
        query: {
          skip: pageParam,
          limit: PAGE_SIZE,
          academic_year_id: activeAcademicYear.id,
        },
        headers: { "X-Academic-Year-ID": activeAcademicYear.id },
      })
      return response.data as AttendancePage
    },
    getNextPageParam: (lastPage, pages) => {
      const loadedCount = pages.reduce(
        (total, page) => total + page.data.length,
        0,
      )
      return loadedCount < lastPage.count ? loadedCount : undefined
    },
    enabled: Boolean(activeAcademicYear),
  })

  const attendancePages = query.data?.pages ?? []
  const records = attendancePages.flatMap((page) => page.data)
  const totalRecords = attendancePages[attendancePages.length - 1]?.count ?? 0

  const exportRecords = async () => {
    if (!activeAcademicYear) return
    try {
      const response = await AttendanceService.exportAttendances({
        query: { academic_year_id: activeAcademicYear.id },
        headers: { "X-Academic-Year-ID": activeAcademicYear.id },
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
      anchor.download = `attendance_${activeAcademicYear.label.replace(/[^a-zA-Z0-9_-]/g, "_")}.csv`
      document.body.appendChild(anchor)
      anchor.click()
      anchor.remove()
      URL.revokeObjectURL(url)
      toast.success("Attendance exported successfully")
    } catch (error) {
      toast.error(errorMessage(error, "Unable to export attendance records"))
    }
  }

  const listState = !activeAcademicYear ? (
    <EmptyState
      title="Select an academic year"
      description="Select an academic year to view attendance records."
    />
  ) : query.isLoading ? (
    <LoadingState title="Loading attendance records…" />
  ) : query.isError ? (
    <ErrorState
      title="Unable to load attendance records"
      description="Check your connection and account permissions, then try again."
      onRetry={() => void query.refetch()}
    />
  ) : undefined

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
            Attendance Records
          </h1>
        </div>
        <Button
          variant="outline"
          onClick={() => void exportRecords()}
          disabled={!activeAcademicYear}
        >
          <Download />
          Export
        </Button>
      </div>
      <DataTable
        columns={columns}
        data={listState ? [] : records.map(rowFromAttendance)}
        selection={selection}
        cardTitle="name"
        title={activeAcademicYear?.label ?? "Academic Year"}
        description="Attendance records for the selected academic year."
        icon={ClipboardList}
        state={listState}
        emptyTitle="No attendance records"
        emptyDescription="There are no records for this academic year yet."
      />
      {listState || records.length === 0 ? null : (
        <div className="flex flex-col items-center justify-between gap-3 sm:flex-row">
          <p className="text-sm text-muted-foreground">
            Loaded {records.length.toLocaleString()} of{" "}
            {totalRecords.toLocaleString()} attendance records
          </p>
          {query.hasNextPage && (
            <Button
              variant="outline"
              onClick={() => void query.fetchNextPage()}
              disabled={query.isFetchingNextPage}
            >
              {query.isFetchingNextPage ? (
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
