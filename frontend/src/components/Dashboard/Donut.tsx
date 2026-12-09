import type { LucideIcon } from "lucide-react"
import type { ReactNode } from "react"

import { type StatTone, statTones } from "@/lib/statTones"

// Ring and legend copied from the BMIRMS `PopulationOverview.tsx`, with English
// text. Hovering a segment or a legend row fades the rest of the card.

export type Segment = {
  key: string
  label: string
  value: number
  tone: StatTone
}

export type ActiveKey = string | null

export const fade = (active: ActiveKey, key: string) =>
  active !== null && active !== key ? "opacity-40" : ""

export const percent = (part: number, whole: number) =>
  whole > 0 ? (part / whole) * 100 : 0
export const fmtPercent = (value: number) =>
  value.toLocaleString(undefined, { maximumFractionDigits: 1 })

export const hoverMove =
  "transition duration-200 hover:-translate-y-0.5 hover:shadow-md motion-reduce:transition-none motion-reduce:hover:translate-y-0"

export function CardTitle({
  icon: Icon,
  children,
  description,
}: {
  icon: LucideIcon
  children: ReactNode
  description?: string
}) {
  return (
    // The same title, icon tile and description as Attendance Over Time.
    <div className="flex items-center gap-3">
      <div className="shrink-0 rounded-lg bg-brand/10 p-2.5 text-brand">
        <Icon className="size-5" aria-hidden="true" />
      </div>
      <div className="min-w-0 flex-1">
        <h2 className="font-semibold tracking-tight">{children}</h2>
        {description ? (
          <p className="mt-1 hidden text-sm text-muted-foreground sm:block">
            {description}
          </p>
        ) : null}
      </div>
    </div>
  )
}

// A ring drawn from circles. The centre shows `total`, or the hovered count.
export function Donut({
  segments,
  total,
  totalLabel,
  active,
  onActive,
  sizeClass = "size-36 sm:size-40",
}: {
  segments: Segment[]
  total: number
  totalLabel: string
  sizeClass?: string
  active: ActiveKey
  onActive: (key: ActiveKey) => void
}) {
  const radius = 44
  const circumference = 2 * Math.PI * radius
  const sum = segments.reduce((acc, item) => acc + item.value, 0)
  let offset = 0
  const current = segments.find((item) => item.key === active)
  return (
    <div
      className={`relative mx-auto shrink-0 ${sizeClass}`}
      role="img"
      aria-label={segments
        .map((item) => `${item.label}: ${item.value.toLocaleString()}`)
        .join(", ")}
    >
      <svg
        viewBox="0 0 120 120"
        className="size-full -rotate-90"
        aria-hidden="true"
      >
        <circle
          cx="60"
          cy="60"
          r={radius}
          fill="none"
          strokeWidth="14"
          className="stroke-muted"
        />
        {segments.map((item) => {
          const length = sum > 0 ? (item.value / sum) * circumference : 0
          const circle = (
            // biome-ignore lint/a11y/noStaticElementInteractions: pointer-only highlight; every figure stays visible without it
            <circle
              key={item.key}
              cx="60"
              cy="60"
              r={radius}
              fill="none"
              strokeWidth={active === item.key ? 18 : 14}
              stroke="currentColor"
              className={`cursor-pointer transition-all duration-200 motion-reduce:transition-none ${statTones[item.tone].text} ${fade(active, item.key)}`}
              strokeDasharray={`${length} ${circumference - length}`}
              strokeDashoffset={-offset}
              onMouseEnter={() => onActive(item.key)}
              onMouseLeave={() => onActive(null)}
            />
          )
          offset += length
          return length > 0 ? circle : null
        })}
      </svg>
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-8 text-center">
        <span className="stat-figure text-xl">
          {(current ? current.value : total).toLocaleString()}
        </span>
        <span className="max-w-full truncate text-xs leading-4 text-muted-foreground">
          {current ? current.label : totalLabel}
        </span>
      </div>
    </div>
  )
}

export function Legend({
  segments,
  active,
  onActive,
}: {
  segments: Segment[]
  active: ActiveKey
  onActive: (key: ActiveKey) => void
}) {
  const sum = segments.reduce((acc, item) => acc + item.value, 0)
  return (
    <ul className="min-w-0 space-y-2.5">
      {segments.map((item) => (
        <li
          key={item.key}
          className={`-mx-1.5 flex cursor-default items-start gap-2 rounded-md px-1.5 py-0.5 transition duration-200 motion-reduce:transition-none ${active === item.key ? "bg-muted" : ""} ${fade(active, item.key)}`}
          onMouseEnter={() => onActive(item.key)}
          onMouseLeave={() => onActive(null)}
        >
          <span
            className={`mt-1 size-2.5 shrink-0 rounded-full bg-current ${statTones[item.tone].text}`}
            aria-hidden="true"
          />
          <span className="min-w-0 leading-4">
            <span className="block text-xs text-muted-foreground">
              {item.label}
            </span>
            <span className="block text-sm font-semibold tabular-nums">
              {fmtPercent(percent(item.value, sum))}%
            </span>
          </span>
        </li>
      ))}
    </ul>
  )
}
