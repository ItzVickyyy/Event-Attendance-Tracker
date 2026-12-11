import { useNavigate } from "@tanstack/react-router"
import { Eye, Pencil, ScanLine, Trash2 } from "lucide-react"
import { useState } from "react"
import type { EventPublic } from "@/client"
import { RowActions } from "@/components/Common/RowActions"
import DeleteEvent from "./DeleteEvent"
import EditEvent from "./EditEvent"

// The Actions cell of the Events table: View | Edit | Scan | ⋮ (Delete).
// View opens the event page, which also holds the roster.
// Scanning needs an open event (the server refuses scans otherwise).
export function scanBlockedReason(status?: string | null) {
  if (!status || status === "open") return undefined
  return status === "draft"
    ? "Open this event to scan"
    : `This event is ${status}, so it cannot be scanned`
}

export function EventActions({ event }: { event: EventPublic }) {
  const navigate = useNavigate()
  const [editOpen, setEditOpen] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const scanBlocked = scanBlockedReason(event.status ?? "draft")
  return (
    <>
      <RowActions
        name={event.event_name}
        actions={[
          {
            label: "View",
            title: "View",
            variant: "tintTeal",
            icon: <Eye aria-hidden="true" />,
            onSelect: () =>
              navigate({
                to: "/events/$eventId",
                params: { eventId: event.id },
              }),
          },
          {
            label: "Edit",
            title: "Edit event",
            variant: "tintBlue",
            icon: <Pencil aria-hidden="true" />,
            onSelect: () => setEditOpen(true),
          },
          {
            label: "Scan",
            title: scanBlocked ?? "Scan",
            disabled: Boolean(scanBlocked),
            variant: "tintGreen",
            icon: <ScanLine aria-hidden="true" />,
            onSelect: () =>
              navigate({ to: "/scanner", search: { event_id: event.id } }),
          },
        ]}
        items={[
          {
            label: "Delete",
            title: "Delete event",
            destructive: true,
            icon: <Trash2 aria-hidden="true" />,
            onSelect: () => setDeleteOpen(true),
          },
        ]}
      />
      {editOpen ? (
        <EditEvent event={event} open={editOpen} onOpenChange={setEditOpen} />
      ) : null}
      {deleteOpen ? (
        <DeleteEvent
          event={event}
          open={deleteOpen}
          onOpenChange={setDeleteOpen}
        />
      ) : null}
    </>
  )
}
