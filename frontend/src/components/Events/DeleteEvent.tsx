import { useMutation, useQueryClient } from "@tanstack/react-query"
import { AlertTriangle, Trash2 } from "lucide-react"
import { useState } from "react"
import { toast } from "sonner"
import type { EventPublic } from "@/client"
import { EventsService } from "@/client"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { LoadingButton } from "@/components/ui/loading-button"
import { eventRosterRelatedQueryKeys } from "@/lib/eventRosterQueryKeys"

interface DeleteEventProps {
  event: EventPublic
  /** Controlled use (the row actions open it): no trigger button is drawn. */
  open?: boolean
  onOpenChange?: (open: boolean) => void
}

export function DeleteEvent({
  event,
  open: controlledOpen,
  onOpenChange,
}: DeleteEventProps) {
  const queryClient = useQueryClient()
  const [ownOpen, setOwnOpen] = useState(false)
  const open = controlledOpen ?? ownOpen
  const setOpen = onOpenChange ?? setOwnOpen

  const mutation = useMutation({
    meta: { skipGlobalInvalidation: true },
    mutationFn: () =>
      EventsService.deleteEvent({
        path: { event_id: event.id },
        throwOnError: true,
      }),
    onSuccess: async () => {
      toast.success("Event deleted successfully")
      setOpen(false)
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["events"] }),
        ...eventRosterRelatedQueryKeys(event.id).map((queryKey) =>
          queryClient.invalidateQueries({ queryKey }),
        ),
      ])
    },
    onError: (error) => {
      toast.error(error.message || "Failed to delete event")
    },
  })

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {controlledOpen === undefined ? (
        <DialogTrigger asChild>
          <Button
            variant="outline"
            size="icon-lg"
            className="text-destructive hover:text-destructive hover:bg-destructive/10"
            aria-label={`Delete ${event.event_name}`}
          >
            <Trash2 className="h-4 w-4" />
          </Button>
        </DialogTrigger>
      ) : null}
      <DialogContent>
        <DialogHeader>
          <AlertTriangle className="mx-auto h-12 w-12 text-destructive" />
          <DialogTitle className="text-center">Delete Event</DialogTitle>
          <DialogDescription className="text-center">
            Are you sure you want to delete <strong>{event.event_name}</strong>?
            This action cannot be undone and will delete all attendance records
            for this event.
          </DialogDescription>
        </DialogHeader>
        <div className="flex justify-end gap-2 py-4">
          <DialogClose asChild>
            <Button type="button" variant="outline">
              Cancel
            </Button>
          </DialogClose>
          <LoadingButton
            loading={mutation.isPending}
            variant="destructive"
            onClick={() => mutation.mutate()}
          >
            Delete
          </LoadingButton>
        </div>
      </DialogContent>
    </Dialog>
  )
}

export default DeleteEvent
