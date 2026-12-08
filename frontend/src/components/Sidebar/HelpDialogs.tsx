import { CircleHelp, Sparkles } from "lucide-react"
import type { ReactNode } from "react"

import { InfoDialog } from "@/components/Common/InfoDialogs"

type DialogProps = { open: boolean; onOpenChange: (open: boolean) => void }

/** Change `id` when adding a release, so the red dot shows again. */
export const LATEST_RELEASE = {
  id: "2026-12-navigation",
  title: "New navigation",
  items: [
    "A new side menu, grouped into Workspace, Operations and Administration.",
    "A top bar with the date and time, notifications, light and dark mode, full screen and your profile menu.",
    "A new Activity Log page.",
    "The academic year is now chosen from the profile menu.",
  ],
}

function Guide({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-1.5">
      <h3 className="font-semibold text-brand">{title}</h3>
      <p>{children}</p>
    </section>
  )
}

export function HelpDialog(props: DialogProps) {
  return (
    <InfoDialog
      {...props}
      icon={CircleHelp}
      title="Get help"
      description="Short guides for the pages in the side menu. You see only the pages your account may use."
    >
      <Guide title="Dashboard">
        The first page after you sign in, with a summary of your work.
      </Guide>
      <Guide title="Activity Log">
        Changes made in the system, newest first. Administrators see every
        account; other accounts see their own. The bell at the top shows what
        other accounts did.
      </Guide>
      <Guide title="Events">
        Create and open events, register attendees and view each event's roster.
      </Guide>
      <Guide title="Sections and Students">
        Browse sections, look up students and manage their ID credentials.
      </Guide>
      <Guide title="Records">Review attendance records.</Guide>
      <Guide title="Scanner">
        Record attendance by NFC, QR or manual search. NFC works only in Chrome
        on Android over a secure (HTTPS) address.
      </Guide>
      <Guide title="Administration">
        User accounts, class representative assignments, attendance corrections
        and audit logs.
      </Guide>
      <Guide title="Your profile menu">
        Select your name at the top right for My Account, Settings, the academic
        year and Log out.
      </Guide>
    </InfoDialog>
  )
}

export function WhatsNewDialog(props: DialogProps) {
  return (
    <InfoDialog
      {...props}
      icon={Sparkles}
      title="What's new"
      description={LATEST_RELEASE.title}
      size="md"
    >
      <ul className="list-disc space-y-1.5 pl-5">
        {LATEST_RELEASE.items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    </InfoDialog>
  )
}
