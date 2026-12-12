import type { ReactNode } from "react"
import { formatClock, formatDay } from "@/lib/dateFormat"

// A timestamp column: the day on top, the time under it, and an optional small
// note (who scanned it, the file name). Every table with a date and time uses
// this, so they all read the same. A missing value is the usual "—".
export function DateTimeCell({
  value,
  note,
  noteTitle,
  mono = false,
  utc = false,
  seconds = false,
  padHour = false,
  timeFirst = false,
}: {
  value?: string | null
  note?: ReactNode
  noteTitle?: string
  /** Note in a mono face (a file name); plain for words like "by Ana". */
  mono?: boolean
  utc?: boolean
  /** Time as "09:52:31 AM" (with seconds, two-digit hour). */
  seconds?: boolean
  padHour?: boolean
  /** Time on the first line, the day under it. */
  timeFirst?: boolean
}) {
  const day = formatDay(value, { utc })
  const time = formatClock(value, { utc, seconds, padHour })
  if (!day && !note) return <span className="text-muted-foreground">—</span>
  return (
    <div className="whitespace-nowrap text-sm">
      {day ? (
        timeFirst ? (
          <>
            <div className="font-medium tabular-nums">{time}</div>
            <div className="text-xs text-muted-foreground">{day}</div>
          </>
        ) : (
          <>
            <div className="font-medium">{day}</div>
            <div className="text-xs tabular-nums text-muted-foreground">
              {time}
            </div>
          </>
        )
      ) : null}
      {note ? (
        <div
          className={`max-w-40 truncate text-xs text-muted-foreground ${
            mono ? "font-mono" : ""
          }`}
          title={noteTitle}
        >
          {note}
        </div>
      ) : null}
    </div>
  )
}
