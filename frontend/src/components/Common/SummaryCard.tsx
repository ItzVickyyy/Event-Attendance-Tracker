import type { LucideIcon } from "lucide-react"

import { AnimatedNumber } from "@/components/Common/AnimatedNumber"
import { Skeleton } from "@/components/ui/skeleton"

// Copied from BMIRMS `routes/_layout/index.tsx`: stat card with an icon tile.
export function SummaryCard({
  title,
  value,
  loading,
  description,
  icon: Icon,
}: {
  title: string
  value: number | undefined
  loading: boolean
  description: string
  icon: LucideIcon
}) {
  return (
    <article className="card-hover rounded-xl border bg-card p-3 shadow-sm sm:p-5">
      {/* Phone: the label across the top; below it the icon tile at the left and
          the number centred beside it. From sm: label and number at the left,
          icon tile at the top right. */}
      <div className="grid grid-cols-[auto_1fr] items-center gap-x-3 gap-y-2 sm:grid-cols-[1fr_auto] sm:items-start sm:gap-y-3">
        <p className="col-span-2 text-sm leading-tight font-medium text-muted-foreground sm:col-span-1 sm:col-start-1 sm:row-start-1 sm:text-base sm:font-semibold sm:tracking-tight sm:text-foreground">
          {title}
        </p>
        <div className="col-start-1 row-start-2 shrink-0 rounded-lg bg-brand/10 p-2 text-brand sm:col-start-2 sm:row-span-2 sm:row-start-1 sm:self-start sm:p-2.5">
          <Icon className="size-5" aria-hidden="true" />
        </div>
        <p className="stat-figure col-start-2 row-start-2 justify-self-center text-center text-3xl sm:col-start-1 sm:justify-self-start sm:text-left 2xl:text-4xl">
          {value !== undefined ? (
            <AnimatedNumber value={value} />
          ) : loading ? (
            <Skeleton className="h-8 w-16 2xl:h-9" />
          ) : (
            "–"
          )}
        </p>
      </div>
      <p className="mt-3 hidden text-sm text-muted-foreground sm:block">
        {description}
      </p>
    </article>
  )
}
