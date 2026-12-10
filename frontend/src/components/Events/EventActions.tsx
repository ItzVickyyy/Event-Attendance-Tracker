import { useNavigate } from "@tanstack/react-router"
import { Eye, Pencil, ScanLine, Trash2 } from "lucide-react"
import { useState } from "react"
import type { EventPublic } from "@/client"
import { RowActions } from "@/components/Common/RowActions"
import DeleteEvent from "./DeleteEvent"
import EditEvent from "./EditEvent"

// The Actions cell of the Events table: View | Edit | Scan | ⋮ (Delete).
// View opens the event page, which also holds the roster.
export function EventActions({ event }: { event: EventPublic }) {
  const navigate = useNavigate()
  const [editOpen, setEditOpen] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)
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
            title: "Scan",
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
