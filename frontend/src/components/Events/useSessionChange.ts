import { useMutation, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import {
  type AttendanceSession,
  activateAttendanceSession,
  closeAttendanceSession,
} from "@/data/attendanceSessions"
import { errorMessage } from "@/lib/errorMessage"
import { eventSessionRelatedQueryKeys } from "@/lib/eventRosterQueryKeys"

// Activate or close one attendance session; shared by the Sessions page and
// the card on the event page.
export function useSessionChange(eventId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    meta: { skipGlobalInvalidation: true },
    mutationFn: async ({
      session,
      action,
    }: {
      session: AttendanceSession
      action: "activate" | "close"
    }) => {
      if (action === "activate") await activateAttendanceSession(session.id)
      else await closeAttendanceSession(session.id)
    },
    onSuccess: async (_data, { action }) => {
      toast.success(
        action === "activate" ? "Session is now active" : "Session closed",
      )
      await Promise.all(
        eventSessionRelatedQueryKeys(eventId).map((queryKey) =>
          queryClient.invalidateQueries({ queryKey }),
        ),
      )
    },
    onError: (error, { action }) => {
      toast.error(
        errorMessage(
          error,
          action === "activate"
            ? "Failed to activate session"
            : "Failed to close session",
        ),
      )
    },
  })
}
