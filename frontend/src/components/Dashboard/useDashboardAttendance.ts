import { keepPreviousData, useQuery } from "@tanstack/react-query"

import { AttendanceService } from "@/client"
import { useAcademicYear } from "@/context/AcademicYearContext"

// The newest attendance records of the selected academic year. EAT's API has no
// summary route, so the Dashboard cards that count records (over time, by
// method) share this one query and its cache entry.
export const RECORD_LIMIT = 1000

export function useDashboardAttendance() {
  const { activeAcademicYear } = useAcademicYear()
  return useQuery({
    queryKey: ["dashboard", "attendance-over-time", activeAcademicYear?.id],
    queryFn: async () =>
      (
        await AttendanceService.readAttendances({
          query: {
            academic_year_id: activeAcademicYear?.id,
            skip: 0,
            limit: RECORD_LIMIT,
          },
        })
      ).data,
    enabled: Boolean(activeAcademicYear),
    placeholderData: keepPreviousData,
  })
}
