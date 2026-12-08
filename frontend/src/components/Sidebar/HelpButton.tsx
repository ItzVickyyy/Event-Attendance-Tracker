import { ChevronUp, CircleHelp, Sparkles } from "lucide-react"

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar"
import { NAV_BUTTON_CLASS, NAV_LABEL_CLASS } from "./navClasses"

function UnseenDot({ className }: { className: string }) {
  return (
    <span
      aria-hidden="true"
      className={`size-2 shrink-0 rounded-full bg-red-500 ${className}`}
    />
  )
}

/**
 * "Get help" at the bottom of the menu. It opens a small menu above the button.
 * The pop-ups are kept by AppSidebar: on a phone the menu closes when an item is
 * chosen, and a pop-up inside it would close with it.
 */
export function HelpButton({
  unseen,
  onHelp,
  onWhatsNew,
}: {
  unseen: boolean
  onHelp: () => void
  onWhatsNew: () => void
}) {
  const { isMobile, setOpenMobile } = useSidebar()
  const choose = (open: () => void) => () => {
    if (isMobile) setOpenMobile(false)
    open()
  }

  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <SidebarMenuButton
              type="button"
              data-testid="sidebar-get-help"
              tooltip="Get help"
              className={NAV_BUTTON_CLASS}
            >
              <CircleHelp aria-hidden="true" />
              <span className={NAV_LABEL_CLASS}>Get help</span>
              {unseen ? (
                <>
                  <UnseenDot className="absolute left-6 top-1.5 group-data-[collapsible=icon]:left-5 group-data-[collapsible=icon]:top-1" />
                  <span className="sr-only">There is something new</span>
                </>
              ) : null}
              <ChevronUp
                aria-hidden="true"
                className="ml-auto size-4 opacity-60 group-data-[collapsible=icon]:hidden"
              />
            </SidebarMenuButton>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            className="w-52"
            side="top"
            align="start"
            sideOffset={8}
          >
            <DropdownMenuItem
              className="min-h-11 gap-2"
              onSelect={choose(onHelp)}
            >
              <CircleHelp className="size-4" aria-hidden="true" />
              Help
            </DropdownMenuItem>
            <DropdownMenuItem
              className="min-h-11 gap-2"
              onSelect={choose(onWhatsNew)}
            >
              <Sparkles className="size-4" aria-hidden="true" />
              What's new
              {unseen ? <UnseenDot className="ml-auto" /> : null}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarMenuItem>
    </SidebarMenu>
  )
}
