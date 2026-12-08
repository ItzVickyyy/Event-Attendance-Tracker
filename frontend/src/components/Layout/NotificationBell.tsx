import { useQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { Bell, BellOff, CheckCheck } from "lucide-react"
import { useState } from "react"

import { HeaderBubble, useBubbleLoop } from "@/components/Layout/HeaderBubble"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { activityTitle, formatActivityTime, readActivity } from "@/lib/activity"

export const HEADER_BUTTON_CLASS =
  "icon-react size-9 shrink-0 border-border bg-card text-foreground shadow-xs hover:bg-muted"

/**
 * What other accounts did recently. The server decides what each account may
 * see, so for accounts that only see their own actions the list stays empty.
 * "Read" is remembered in this browser, per account.
 */
export function NotificationBell({ ownerId }: { ownerId: string }) {
  const storageKey = `eat-notifications-seen:${ownerId}`
  const [seenAt, setSeenAt] = useState(() => {
    try {
      return Number(localStorage.getItem(storageKey)) || 0
    } catch {
      return 0
    }
  })
  const bell = useQuery({
    queryKey: ["notifications", ownerId],
    queryFn: () => readActivity({ others_only: true, limit: 20 }),
    refetchInterval: 45_000,
    staleTime: 15_000,
  })
  const items = bell.data?.data ?? []
  const isUnread = (occurredAt: string) => Date.parse(occurredAt) > seenAt
  const unread = items.filter((item) => isUnread(item.occurred_at)).length
  const [menuOpen, setMenuOpen] = useState(false)
  // The newest unread notices, a few words each, in the bubble under the bell.
  const bubble = useBubbleLoop(
    items
      .filter((item) => isUnread(item.occurred_at))
      .slice(0, 3)
      .map(
        (item) =>
          `${activityTitle(item)} · ${item.actor_name ?? "Removed account"}`,
      ),
    menuOpen,
  )

  const markAllRead = () => {
    const latest = items[0] ? Date.parse(items[0].occurred_at) : Date.now()
    setSeenAt(latest)
    try {
      localStorage.setItem(storageKey, String(latest))
    } catch {
      // Still read for this visit.
    }
  }

  return (
    <div className="relative">
      <HeaderBubble
        text={bubble.text}
        visible={bubble.visible}
        testId="notification-bubble"
        placement="below-center"
        phoneTop="top-[7rem]"
        hideOnReducedMotion
      />
      <DropdownMenu
        open={menuOpen}
        onOpenChange={(open) => {
          setMenuOpen(open)
          if (open) void bell.refetch()
        }}
      >
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            variant="outline"
            size="icon"
            data-testid="notification-bell"
            className={`${HEADER_BUTTON_CLASS} icon-bell relative`}
            aria-label={
              unread > 0 ? `Notifications, ${unread} unread` : "Notifications"
            }
            title="Notifications"
          >
            <Bell className="size-4" aria-hidden="true" />
            {unread > 0 ? (
              <span
                data-testid="notification-badge"
                aria-hidden="true"
                className="absolute -right-1.5 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-semibold leading-none text-white tabular-nums"
              >
                {unread}
              </span>
            ) : null}
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="end"
          sideOffset={8}
          collisionPadding={8}
          className="max-h-[min(34rem,var(--radix-dropdown-menu-content-available-height))] w-[min(25rem,calc(100vw-1.5rem))] overflow-y-auto p-0"
        >
          <div className="sticky top-0 z-10 flex items-center justify-between gap-2 border-b border-t-2 border-t-brand bg-popover px-3 py-2.5">
            <DropdownMenuLabel className="p-0">
              <span className="block text-sm font-semibold">Notifications</span>
              <span className="block text-xs font-normal text-muted-foreground">
                {unread > 0 ? `${unread} unread` : "You are all caught up"}
              </span>
            </DropdownMenuLabel>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="gap-1.5 px-2 text-xs"
              disabled={unread === 0}
              onClick={markAllRead}
            >
              <CheckCheck className="size-4" aria-hidden="true" />
              Mark all read
            </Button>
          </div>
          {items.length === 0 ? (
            <div className="flex flex-col items-center gap-2 px-4 py-8 text-center">
              <BellOff
                className="size-6 text-muted-foreground"
                aria-hidden="true"
              />
              <p className="text-sm font-medium">
                {bell.isError
                  ? "Notifications could not be loaded"
                  : "No notifications"}
              </p>
            </div>
          ) : (
            <ul>
              {items.map((item) => (
                <li
                  key={item.id}
                  className={`border-b px-3 py-2.5 last:border-b-0 ${
                    isUnread(item.occurred_at) ? "bg-brand/5" : ""
                  }`}
                >
                  <p className="break-words text-sm font-medium leading-5">
                    {activityTitle(item)}
                  </p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {item.actor_name ?? "Removed account"} ·{" "}
                    {formatActivityTime(item.occurred_at)}
                  </p>
                </li>
              ))}
            </ul>
          )}
          <DropdownMenuSeparator className="m-0" />
          <DropdownMenuItem asChild className="justify-center py-2.5">
            <Link to="/activity-log">Open Activity Log</Link>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
}
