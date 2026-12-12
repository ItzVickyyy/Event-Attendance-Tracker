// The one way EAT writes dates and times in tables, exports and cards:
//   date       Dec 05, 2026
//   time       1:05 PM            (seconds only when asked for)
//   date-time  Dec 05, 2026, 1:05 PM
// Plain strings are used instead of `Intl` time formatting because newer
// browsers put a narrow no-break space before AM/PM, which breaks searches
// and exports.

const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
]

type Options = {
  /** Add seconds to the time ("1:05:09 PM"). Exports and audit trails only. */
  seconds?: boolean
  /** Two-digit hour, "09:52 AM". */
  padHour?: boolean
  /** Show the moment in UTC instead of the browser's time zone. */
  utc?: boolean
}

const pad = (value: number) => String(value).padStart(2, "0")

const toDate = (value: string | Date | null | undefined) => {
  if (!value) return null
  const date = value instanceof Date ? value : new Date(value)
  return Number.isNaN(date.getTime()) ? null : date
}

const parts = (date: Date, utc: boolean) => ({
  year: utc ? date.getUTCFullYear() : date.getFullYear(),
  month: utc ? date.getUTCMonth() : date.getMonth(),
  day: utc ? date.getUTCDate() : date.getDate(),
  hours: utc ? date.getUTCHours() : date.getHours(),
  minutes: utc ? date.getUTCMinutes() : date.getMinutes(),
  secs: utc ? date.getUTCSeconds() : date.getSeconds(),
})

const dateText = (p: ReturnType<typeof parts>) =>
  `${MONTHS[p.month]} ${pad(p.day)}, ${p.year}`

const timeText = (
  p: ReturnType<typeof parts>,
  seconds?: boolean,
  padHour?: boolean,
) => {
  const hour = p.hours % 12 || 12
  return `${padHour ? pad(hour) : hour}:${pad(p.minutes)}${
    seconds ? `:${pad(p.secs)}` : ""
  } ${p.hours >= 12 ? "PM" : "AM"}`
}

// "2026-10-22" -> "Oct 22, 2026". A full timestamp works too.
export const formatDate = (value: string | Date | null | undefined) => {
  if (!value) return ""
  if (typeof value === "string") {
    const [year, month, day] = value.split("-").map(Number)
    if (year && month && day && value.length <= 10)
      return dateText({
        year,
        month: month - 1,
        day,
        hours: 0,
        minutes: 0,
        secs: 0,
      })
  }
  const date = toDate(value)
  return date ? dateText(parts(date, false)) : String(value)
}

// "13:05" or "13:05:00" -> "1:05 PM". A full timestamp works too.
export const formatTime = (value: string | null | undefined) => {
  if (!value) return null
  if (value.includes("T") || value.includes(" ")) return formatClock(value)
  const [hours, minutes] = value.split(":").map(Number)
  if (Number.isNaN(hours) || Number.isNaN(minutes)) return value
  return timeText({ year: 0, month: 0, day: 0, hours, minutes, secs: 0 })
}

// A timestamp as a day: "Dec 05, 2026".
export const formatDay = (
  value: string | Date | null | undefined,
  { utc = false }: Options = {},
) => {
  const date = toDate(value)
  return date ? dateText(parts(date, utc)) : ""
}

// A timestamp as a time: "1:05 PM".
export const formatClock = (
  value: string | Date | null | undefined,
  { seconds, padHour, utc = false }: Options = {},
) => {
  const date = toDate(value)
  return date ? timeText(parts(date, utc), seconds, padHour) : ""
}

// A timestamp as day and time: "Dec 05, 2026, 1:05 PM".
export const formatDateTime = (
  value: string | Date | null | undefined,
  options: Options = {},
) => {
  const date = toDate(value)
  if (!date) return ""
  const p = parts(date, options.utc ?? false)
  return `${dateText(p)}, ${timeText(p, options.seconds, options.padHour)}`
}
