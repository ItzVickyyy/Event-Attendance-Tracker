import { Link } from "@tanstack/react-router"
import { useState } from "react"

import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
} from "@/components/ui/sidebar"
import { SITE } from "@/config/site"
import { HelpButton } from "./HelpButton"
import { HelpDialog, LATEST_RELEASE, WhatsNewDialog } from "./HelpDialogs"
import { ReconstructionNavigation } from "./ReconstructionNavigation"
import { SidebarBackdrop } from "./SidebarBackdrop"

const SEEN_KEY = "eat-whats-new-seen"

function Brand() {
  return (
    <Link to="/" className="flex items-center gap-2">
      <img
        src={SITE.logo}
        alt={`${SITE.fullName} logo`}
        className="size-8 shrink-0 rounded-full bg-white object-contain p-0.5"
      />
      <span className="flex flex-col whitespace-nowrap leading-tight transition-opacity duration-150 ease-out group-data-[collapsible=icon]:opacity-0 group-data-[state=expanded]:delay-150">
        <span className="font-semibold">{SITE.brandName}</span>
        <span className="text-xs text-sidebar-foreground/65">
          {SITE.systemName}
        </span>
      </span>
    </Link>
  )
}

export function AppSidebar() {
  const [helpOpen, setHelpOpen] = useState(false)
  const [whatsNewOpen, setWhatsNewOpen] = useState(false)
  const [unseen, setUnseen] = useState(() => {
    try {
      return localStorage.getItem(SEEN_KEY) !== LATEST_RELEASE.id
    } catch {
      return false
    }
  })

  const openWhatsNew = () => {
    setWhatsNewOpen(true)
    setUnseen(false)
    try {
      localStorage.setItem(SEEN_KEY, LATEST_RELEASE.id)
    } catch {
      // The dot comes back on the next visit.
    }
  }

  return (
    <>
      <Sidebar collapsible="icon">
        <SidebarBackdrop />
        <SidebarHeader className="relative h-16 min-h-16 justify-center overflow-hidden border-b border-sidebar-border px-4 py-2 transition-[padding] duration-300 ease-sidebar group-data-[collapsible=icon]:px-2">
          <Brand />
        </SidebarHeader>
        <SidebarContent className="relative pt-3">
          <ReconstructionNavigation />
        </SidebarContent>
        <SidebarFooter className="relative border-t border-sidebar-border p-2">
          <HelpButton
            unseen={unseen}
            onHelp={() => setHelpOpen(true)}
            onWhatsNew={openWhatsNew}
          />
        </SidebarFooter>
      </Sidebar>
      <HelpDialog open={helpOpen} onOpenChange={setHelpOpen} />
      <WhatsNewDialog open={whatsNewOpen} onOpenChange={setWhatsNewOpen} />
    </>
  )
}

export default AppSidebar
