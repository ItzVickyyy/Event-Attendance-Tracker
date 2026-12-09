import { CalendarDays, Clock3 } from "lucide-react"
import { useEffect, useState } from "react"

const format = (options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("en-US", options)

const longDate = format({
  weekday: "long",
  month: "long",
  day: "numeric",
  year: "numeric",
})
const shortDate = format({ weekday: "short", month: "short", day: "numeric" })
const clock = format({ hour: "2-digit", minute: "2-digit", second: "2-digit" })

/**
 * Date and ticking time. It owns the once-a-second state, so only this small
 * piece draws every second, not the whole layout.
 */
export function HeaderClock() {
  const [now, setNow] = useState(() => new Date())

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000)
    return () => window.clearInterval(timer)
  }, [])

  return (
    <div className="hidden min-w-0 items-center gap-3 text-xs text-muted-foreground sm:flex sm:text-sm">
      <span className="inline-flex min-w-0 items-center gap-1.5 whitespace-nowrap">
        <CalendarDays className="size-4 shrink-0" aria-hidden="true" />
        <span className="lg:hidden">{shortDate.format(now)}</span>
        <span className="hidden lg:inline" data-testid="header-date">
          {longDate.format(now)}
        </span>
      </span>
      <span className="hidden items-center gap-1.5 whitespace-nowrap tabular-nums sm:inline-flex">
        <Clock3 className="size-4 shrink-0" aria-hidden="true" />
        <span>{clock.format(now)}</span>
      </span>
    </div>
  )
}
