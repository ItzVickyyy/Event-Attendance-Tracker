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
}: {
  value?: string | null
  note?: ReactNode
  noteTitle?: string
  /** Note in a mono face (a file name); plain for words like "by Ana". */
  mono?: boolean
  utc?: boolean
}) {
  const day = formatDay(value, { utc })
  if (!day && !note) return <span className="text-muted-foreground">—</span>
  return (
    <div className="whitespace-nowrap text-sm">
      {day ? (
        <>
          <div className="font-medium">{day}</div>
          <div className="text-xs text-muted-foreground">
            {formatClock(value, { utc })}
          </div>
        </>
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
