import {
  type QueryClient,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import {
  Bell,
  BellOff,
  CalendarDays,
  Check,
  CheckCheck,
  ClipboardCheck,
  FileUp,
  type LucideIcon,
  SlidersHorizontal,
  UserRound,
} from "lucide-react"
import { useEffect, useState } from "react"
import { type NotificationItem, NotificationsService } from "@/client"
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
import { activityTitle } from "@/lib/activity"

const MINUTE = 60_000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR
// The list comes from the server and the read state is kept per account there,
// so it is the same in every browser. Refreshed about every 45 seconds while the
// page is visible, when the window gets focus again and when the menu opens.
const REFRESH_MS = 45_000

type BellData = { data: NotificationItem[]; unread_count: number }

type DayGroup = "today" | "yesterday" | "earlier"
const DAY_GROUPS: { key: DayGroup; label: string }[] = [
  { key: "today", label: "Today" },
  { key: "yesterday", label: "Yesterday" },
  { key: "earlier", label: "Earlier" },
]

// One icon per kind of notice (colour is never the only cue).
function noticeIcon(resource: string): LucideIcon {
  const area = resource.split("/")[0]
  if (area === "users" || area === "class-representatives") return UserRound
  if (area.startsWith("attendance")) return ClipboardCheck
  if (area === "events" || area === "event-registrations") return CalendarDays
  if (area === "import-batches") return FileUp
  return SlidersHorizontal
}

// Calendar day in this computer's time zone; the server sends newest first.
function dayGroup(occurredAt: string, now: number): DayGroup {
  const startOfToday = new Date(now)
  startOfToday.setHours(0, 0, 0, 0)
  const at = Date.parse(occurredAt)
  if (at >= startOfToday.getTime()) return "today"
  if (at >= startOfToday.getTime() - DAY) return "yesterday"
  return "earlier"
}

function timeAgo(occurredAt: string, now: number): string {
  const formatter = new Intl.RelativeTimeFormat("en", { numeric: "auto" })
  const age = Math.max(0, now - Date.parse(occurredAt))
  if (age < MINUTE) return formatter.format(0, "second")
  if (age < HOUR) return formatter.format(-Math.floor(age / MINUTE), "minute")
  if (age < DAY) return formatter.format(-Math.floor(age / HOUR), "hour")
  return formatter.format(-Math.floor(age / DAY), "day")
}

// Re-reads the clock every 30 seconds so "5 minutes ago" keeps up while open.
function useNow() {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30_000)
    return () => window.clearInterval(timer)
  }, [])
  return now
}

function NotificationRow({
  item,
  now,
  onRead,
}: {
  item: NotificationItem
  now: number
  onRead: (id: string) => void
}) {
  const read = item.read
  const Icon = noticeIcon(item.resource)
  const failed = item.outcome !== "success"
  return (
    <li
      data-testid="notification-item"
      data-read={read ? "true" : "false"}
      className={`flex items-start gap-3 border-b px-3 py-3 last:border-b-0 ${
        read ? "" : "bg-brand/5"
      }`}
    >
      <span
        aria-hidden="true"
        className={`flex size-8 shrink-0 items-center justify-center rounded-full ${
          failed
            ? "bg-destructive text-white"
            : read
              ? "bg-muted text-muted-foreground"
              : "bg-primary text-primary-foreground"
        }`}
      >
        <Icon className="size-4" />
      </span>
      <div className="min-w-0 flex-1">
        <p
          className={`break-words text-sm leading-5 ${
            read ? "text-muted-foreground" : "font-medium"
          }`}
        >
          {read ? null : <span className="sr-only">Unread: </span>}
          {activityTitle(item)}
        </p>
        <p className="mt-1 text-xs text-muted-foreground">
          {item.actor_name ?? "Removed account"} ·{" "}
          {timeAgo(item.occurred_at, now)}
        </p>
      </div>
      {read ? null : (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-11 shrink-0 text-muted-foreground sm:size-8"
          aria-label="Mark as read"
          title="Mark as read"
          onClick={() => onRead(item.id)}
        >
          <Check className="size-4" aria-hidden="true" />
        </Button>
      )}
    </li>
  )
}

export const HEADER_BUTTON_CLASS =
  "icon-react size-9 shrink-0 border-border bg-card text-foreground shadow-xs hover:bg-muted dark:border-input dark:bg-input/30 dark:hover:bg-input/50"

function patchCache(
  queryClient: QueryClient,
  key: readonly unknown[],
  change: (current: BellData) => BellData,
) {
  queryClient.setQueryData<BellData>(key, (current) =>
    current ? change(current) : current,
  )
}

/**
 * What other accounts did recently. The server decides what each account may
 * see (for accounts that only see their own actions the list stays empty) and
 * keeps who has read what, per account.
 */
export function NotificationBell({ ownerId }: { ownerId: string }) {
  const queryClient = useQueryClient()
  // The key carries the account, so one person's list is never drawn for the
  // next person who signs in on the same browser.
  const queryKey = ["notifications", ownerId] as const
  const bell = useQuery({
    queryKey,
    queryFn: async () => {
      const response = await NotificationsService.listNotifications()
      if (!response.data) throw new Error("Unable to load notifications")
      return response.data
    },
    refetchInterval: REFRESH_MS,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
    staleTime: 15_000,
  })
  const items = bell.data?.data ?? []
  const unread = bell.data?.unread_count ?? 0

  const markOne = useMutation({
    mutationFn: (id: string) =>
      NotificationsService.markNotificationRead({
        path: { notification_id: id },
      }),
    onMutate: (id) =>
      patchCache(queryClient, queryKey, (current) => {
        const wasUnread = current.data.some((i) => i.id === id && !i.read)
        return {
          data: current.data.map((i) =>
            i.id === id ? { ...i, read: true } : i,
          ),
          unread_count: Math.max(0, current.unread_count - (wasUnread ? 1 : 0)),
        }
      }),
    onSettled: () => queryClient.invalidateQueries({ queryKey }),
  })

  const markAll = useMutation({
    mutationFn: () => NotificationsService.markAllNotificationsRead(),
    onMutate: () =>
      patchCache(queryClient, queryKey, (current) => ({
        data: current.data.map((i) => ({ ...i, read: true })),
        unread_count: 0,
      })),
    onSettled: () => queryClient.invalidateQueries({ queryKey }),
  })

  const [menuOpen, setMenuOpen] = useState(false)
  const [filter, setFilter] = useState<"all" | "unread">("all")
  const now = useNow()
  const shown = filter === "unread" ? items.filter((i) => !i.read) : items
  const groups = DAY_GROUPS.map(({ key, label }) => ({
    label,
    items: shown.filter((i) => dayGroup(i.occurred_at, now) === key),
  })).filter((g) => g.items.length > 0)
  // The newest unread notices, a few words each, in the bubble under the bell.
  const bubble = useBubbleLoop(
    items
      .filter((item) => !item.read)
      .slice(0, 3)
      .map(
        (item) =>
          `${activityTitle(item)} · ${item.actor_name ?? "Removed account"}`,
      ),
    menuOpen,
  )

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
                {unread > 99 ? "99+" : unread}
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
          <div className="sticky top-0 z-10 bg-popover">
            <div className="flex items-center justify-between gap-2 border-t-2 border-t-brand px-3 py-2.5">
              <DropdownMenuLabel className="p-0">
                <span className="block text-sm font-semibold">
                  Notifications
                </span>
                <span className="block text-xs font-normal text-muted-foreground">
                  {unread > 0 ? `${unread} unread` : "You are all caught up"}
                </span>
              </DropdownMenuLabel>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="min-h-11 gap-1.5 px-2 text-xs sm:min-h-8"
                disabled={unread === 0}
                aria-label="Mark all as read"
                title="Mark all as read"
                onClick={() => markAll.mutate()}
              >
                <CheckCheck className="size-4" aria-hidden="true" />
                Mark all read
              </Button>
            </div>
            {items.length > 0 ? (
              <fieldset
                aria-label="Filter notifications"
                className="m-0 flex min-w-0 gap-1 border-0 border-b p-0 px-3 pb-2"
              >
                {(["all", "unread"] as const).map((value) => (
                  <button
                    key={value}
                    type="button"
                    data-testid={`notification-filter-${value}`}
                    aria-pressed={filter === value}
                    onClick={() => setFilter(value)}
                    className={`min-h-11 rounded-md px-3 text-xs font-medium sm:min-h-8 ${
                      filter === value
                        ? "bg-primary text-primary-foreground"
                        : "text-muted-foreground hover:bg-muted hover:text-foreground"
                    }`}
                  >
                    {value === "all" ? "All" : "Unread"}
                  </button>
                ))}
              </fieldset>
            ) : (
              <DropdownMenuSeparator className="m-0" />
            )}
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
              {bell.isError ? null : (
                <p className="text-xs text-muted-foreground">
                  Changes made by other accounts will show up here.
                </p>
              )}
            </div>
          ) : shown.length === 0 ? (
            <p
              data-testid="notification-none-unread"
              className="px-4 py-8 text-center text-sm text-muted-foreground"
            >
              No unread notifications
            </p>
          ) : (
            groups.map(({ label, items: groupItems }) => (
              <section key={label} aria-label={label}>
                <h3 className="border-b bg-muted/40 px-3 py-1.5 text-xs font-semibold text-muted-foreground">
                  {label}
                </h3>
                <ul>
                  {groupItems.map((item) => (
                    <NotificationRow
                      key={item.id}
                      item={item}
                      now={now}
                      onRead={(id) => markOne.mutate(id)}
                    />
                  ))}
                </ul>
              </section>
            ))
          )}
          <DropdownMenuSeparator className="m-0" />
          <DropdownMenuItem
            asChild
            className="min-h-11 justify-center py-2.5 sm:min-h-0"
          >
            <Link to="/activity-log">Open Activity Log</Link>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
}
