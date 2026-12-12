import {
  CircleCheck,
  CircleDot,
  Clock,
  FilePen,
  LogIn,
  type LucideIcon,
  Repeat,
  SunMoon,
} from "lucide-react"
import type { ReactNode } from "react"

import { cn } from "@/lib/utils"

// Pieces shared by the Add Event and Edit Event pop-ups, so both look alike.

export type Mode = "time_in_only" | "time_in_time_out"
export type Status = "draft" | "open" | "closed"

export const controlClass = "h-11"

export const MODES: {
  value: Mode
  label: string
  description: string
  icon: LucideIcon
}[] = [
  {
    value: "time_in_only",
    label: "Time-In Only",
    description: "Attendees are scanned once, when they arrive.",
    icon: LogIn,
  },
  {
    value: "time_in_time_out",
    label: "Time-In & Time-Out",
    description: "Attendees are scanned when they arrive and when they leave.",
    icon: Repeat,
  },
]

export const SESSION_PLANS: {
  value: "one" | "day"
  label: string
  description: string
  icon: LucideIcon
}[] = [
  {
    value: "one",
    label: "One Session",
    description: "Each attendee is recorded once for the event.",
    icon: Clock,
  },
  {
    value: "day",
    label: "Morning and Afternoon",
    description: "Each attendee is recorded in the morning and again later.",
    icon: SunMoon,
  },
]

export const STATUSES: {
  value: Status
  label: string
  description: string
  icon: LucideIcon
}[] = [
  {
    value: "draft",
    label: "Draft",
    description: "Not open for scanning yet.",
    icon: FilePen,
  },
  {
    value: "open",
    label: "Open",
    description: "Scanners can take attendance.",
    icon: CircleDot,
  },
  {
    value: "closed",
    label: "Closed",
    description: "The event has ended.",
    icon: CircleCheck,
  },
]

export function Field({
  id,
  label,
  required,
  error,
  className,
  children,
}: {
  id: string
  label: string
  required?: boolean
  error?: string
  className?: string
  children: ReactNode
}) {
  return (
    <div className={cn("grid content-start gap-2", className)}>
      <label htmlFor={id} className="text-sm font-medium">
        {label}
        {required ? (
          <span className="text-destructive" aria-hidden="true">
            {" "}
            *
          </span>
        ) : null}
      </label>
      {children}
      {error ? (
        <p id={`${id}-error`} className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  )
}

// A group of option cards (radio buttons), the chosen one in brand colour.
export function ChoiceCards<T extends string>({
  name,
  legend,
  options,
  value,
  onChange,
  columns,
}: {
  name: string
  legend: string
  options: {
    value: T
    label: string
    description: string
    icon: LucideIcon
  }[]
  value: T
  onChange: (value: T) => void
  columns: string
}) {
  return (
    <fieldset className="min-w-0">
      <legend className="mb-2 text-sm font-medium">{legend}</legend>
      <div className={cn("grid gap-3", columns)}>
        {options.map((option) => {
          const Icon = option.icon
          const checked = value === option.value
          return (
            <label
              key={option.value}
              className={cn(
                "relative flex min-h-11 cursor-pointer items-start gap-3 rounded-lg border bg-background p-3 transition-colors hover:border-brand/40 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring/40",
                checked && "border-brand bg-brand/5 hover:border-brand",
              )}
            >
              <input
                type="radio"
                name={name}
                value={option.value}
                checked={checked}
                onChange={() => onChange(option.value)}
                className="sr-only"
              />
              <span
                className={cn(
                  "shrink-0 rounded-md p-2 transition-colors",
                  checked
                    ? "bg-brand text-white"
                    : "bg-muted text-muted-foreground",
                )}
              >
                <Icon className="size-4" aria-hidden="true" />
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-medium">
                  {option.label}
                </span>
                <span className="mt-0.5 block text-xs text-muted-foreground">
                  {option.description}
                </span>
              </span>
            </label>
          )
        })}
      </div>
    </fieldset>
  )
}
