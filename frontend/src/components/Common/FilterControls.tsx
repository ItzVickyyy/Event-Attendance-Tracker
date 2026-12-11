import { Search, X } from "lucide-react"
import { formControlClass } from "@/components/Common/formStyles"
import { Button } from "@/components/ui/button"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { cn } from "@/lib/utils"

// Labelled filter controls for the BMIRMS filter band: a small label above
// each control, controls 44px tall.
export const filterLabelClass =
  "flex min-w-0 flex-col gap-1.5 text-xs font-medium text-muted-foreground"

export function FilterSearch({
  label = "Search",
  ariaLabel,
  value,
  onChange,
  placeholder,
  className,
}: {
  label?: string
  /** Accessible name of the box when it differs from the visible label. */
  ariaLabel?: string
  value: string
  onChange: (value: string) => void
  placeholder: string
  className?: string
}) {
  return (
    <label className={cn(filterLabelClass, className)}>
      <span>{label}</span>
      <span className="relative block">
        <Search
          className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden="true"
        />
        <input
          aria-label={ariaLabel}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder={placeholder}
          className={`${formControlClass} pl-9`}
        />
      </span>
    </label>
  )
}

export function FilterSelect({
  id,
  label,
  value,
  onChange,
  options,
  className,
}: {
  id: string
  label: string
  value: string
  onChange: (value: string) => void
  options: readonly { value: string; label: string }[]
  className?: string
}) {
  return (
    <label htmlFor={id} className={cn(filterLabelClass, className)}>
      <span>{label}</span>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger id={id} className="w-full data-[size=default]:h-11">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {options.map((item) => (
            <SelectItem key={item.value} value={item.value}>
              {item.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </label>
  )
}

export function FilterDate({
  id,
  label,
  value,
  onChange,
  className,
}: {
  id: string
  label: string
  /** A day as YYYY-MM-DD, or "" for any day. */
  value: string
  onChange: (value: string) => void
  className?: string
}) {
  return (
    <label htmlFor={id} className={cn(filterLabelClass, className)}>
      <span>{label}</span>
      <input
        id={id}
        type="date"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className={formControlClass}
      />
    </label>
  )
}

export function ResetFiltersButton({ onClick }: { onClick: () => void }) {
  return (
    <Button
      type="button"
      variant="outline"
      className="min-h-11"
      onClick={onClick}
    >
      <X aria-hidden="true" />
      Reset filters
    </Button>
  )
}
