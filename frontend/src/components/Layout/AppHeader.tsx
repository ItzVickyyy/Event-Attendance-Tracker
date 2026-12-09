import { Maximize2, Minimize2, Moon, Sun } from "lucide-react"
import { useEffect, useState } from "react"

import { AcademicYearMenu } from "@/components/Layout/AcademicYearMenu"
import { HeaderClock } from "@/components/Layout/HeaderClock"
import {
  HEADER_BUTTON_CLASS,
  NotificationBell,
} from "@/components/Layout/NotificationBell"
import { User } from "@/components/Sidebar/User"
import { useTheme } from "@/components/theme-provider"
import { persistAccountAppearanceTheme } from "@/components/UserSettings/AppearanceSettings"
import { Button } from "@/components/ui/button"
import { SidebarTrigger } from "@/components/ui/sidebar"
import useAuth from "@/hooks/useAuth"

/** Menu button, date and time, academic year, notifications, theme, full screen, profile. Date, time and full screen are not shown on phones. */
export function AppHeader() {
  const { user } = useAuth()
  const { resolvedTheme, setTheme } = useTheme()
  const [isFullscreen, setIsFullscreen] = useState(false)
  // A soft shadow under the sticky header once the page has scrolled.
  const [isScrolled, setIsScrolled] = useState(false)
  const isDark = resolvedTheme === "dark"
  const themeLabel = isDark ? "Switch to light mode" : "Switch to dark mode"
  const screenLabel = isFullscreen ? "Exit full screen" : "Enter full screen"

  useEffect(() => {
    const onFullscreen = () =>
      setIsFullscreen(Boolean(document.fullscreenElement))
    const onScroll = () => setIsScrolled(window.scrollY > 4)
    onScroll()
    document.addEventListener("fullscreenchange", onFullscreen)
    window.addEventListener("scroll", onScroll, { passive: true })
    return () => {
      document.removeEventListener("fullscreenchange", onFullscreen)
      window.removeEventListener("scroll", onScroll)
    }
  }, [])

  return (
    <header
      className={`sticky top-0 z-10 flex min-h-16 shrink-0 items-center gap-3 border-b bg-background/95 px-3 py-2 backdrop-blur transition-shadow duration-200 sm:px-4 ${
        isScrolled ? "shadow-sm" : ""
      }`}
    >
      <div className="flex min-w-0 flex-1 items-center gap-3">
        {/* Phone: the burger sits in a box like the other header buttons. */}
        <SidebarTrigger className="shrink-0 text-muted-foreground max-sm:size-9 max-sm:border max-sm:border-border max-sm:bg-card max-sm:text-foreground max-sm:shadow-xs max-sm:hover:bg-muted max-sm:dark:border-input max-sm:dark:bg-input/30 max-sm:dark:hover:bg-input/50 sm:-ml-1" />
        <HeaderClock />
      </div>

      <div className="ml-auto flex shrink-0 items-center justify-end gap-2">
        <AcademicYearMenu />
        {user?.id ? <NotificationBell ownerId={user.id} /> : null}
        <Button
          type="button"
          variant="outline"
          size="icon"
          data-testid="top-nav-theme-toggle"
          className={`${HEADER_BUTTON_CLASS} icon-turn`}
          aria-label={themeLabel}
          title={themeLabel}
          onClick={() => {
            const nextTheme = isDark ? "light" : "dark"
            setTheme(nextTheme)
            persistAccountAppearanceTheme(nextTheme, user?.id)
          }}
        >
          {isDark ? <Sun className="size-4" /> : <Moon className="size-4" />}
        </Button>
        {/* Hidden on phones, and where the browser cannot do full screen. */}
        {document.fullscreenEnabled ? (
          <Button
            type="button"
            variant="outline"
            size="icon"
            data-testid="top-nav-fullscreen"
            className={`${HEADER_BUTTON_CLASS} icon-grow hidden sm:inline-flex`}
            aria-label={screenLabel}
            title={screenLabel}
            onClick={() => {
              if (document.fullscreenElement) void document.exitFullscreen()
              else void document.documentElement.requestFullscreen()
            }}
          >
            {isFullscreen ? (
              <Minimize2 className="size-4" />
            ) : (
              <Maximize2 className="size-4" />
            )}
          </Button>
        ) : null}
        <div aria-hidden="true" className="mx-1 h-7 w-px shrink-0 bg-border" />
        <User />
      </div>
    </header>
  )
}
