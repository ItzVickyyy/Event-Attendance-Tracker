import { CalendarDays, Info, ScanLine, Users, WifiOff } from "lucide-react"
import { useState } from "react"

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { cn } from "@/lib/utils"

const POINTS = [
  {
    icon: CalendarDays,
    title: "Events",
    text: "Plan events and see who attended each session.",
  },
  {
    icon: ScanLine,
    title: "NFC, QR and manual check-in",
    text: "Tap a card, scan a code or search by name.",
  },
  {
    icon: WifiOff,
    title: "Works offline",
    text: "Scans are kept on the phone and sent when the signal returns.",
  },
  {
    icon: Users,
    title: "Sections and rosters",
    text: "Class representatives keep their section's list up to date.",
  },
] as const

/** Opens the "About this system" popup. Used on the sign-in page. */
export function AboutButton({ className }: { className?: string }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button
        type="button"
        data-testid="about-button"
        onClick={() => setOpen(true)}
        className={cn(
          "inline-flex min-h-11 items-center gap-2 rounded-full px-4 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          className,
        )}
      >
        <Info aria-hidden="true" className="size-4" />
        About this system
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Event Attendance Tracker</DialogTitle>
            <DialogDescription>
              Attendance for the College of Computer Studies Student Council
              events, taken by NFC card, QR code or name search.
            </DialogDescription>
          </DialogHeader>
          <ul className="grid gap-3">
            {POINTS.map(({ icon: Icon, title, text }) => (
              <li key={title} className="flex items-start gap-3">
                <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
                  <Icon aria-hidden="true" className="size-4" />
                </span>
                <div>
                  <p className="text-sm font-semibold">{title}</p>
                  <p className="text-sm text-muted-foreground">{text}</p>
                </div>
              </li>
            ))}
          </ul>
        </DialogContent>
      </Dialog>
    </>
  )
}
