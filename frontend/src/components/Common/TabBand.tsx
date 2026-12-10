import { Button } from "@/components/ui/button"

// The tab band of a card, copied from BMIRMS `records.tsx`: the active tab is a
// filled button, the others are plain.
export function TabBand<T extends string>({
  label,
  tabs,
  value,
  onChange,
}: {
  label: string
  tabs: readonly { id: T; label: string }[]
  value: T
  onChange: (id: T) => void
}) {
  return (
    <div
      className="flex flex-wrap gap-2 border-b px-4 py-3 sm:px-5"
      role="tablist"
      aria-label={label}
    >
      {tabs.map((tab) => (
        <Button
          key={tab.id}
          type="button"
          role="tab"
          variant={value === tab.id ? "default" : "ghost"}
          aria-selected={value === tab.id}
          onClick={() => onChange(tab.id)}
          className="min-h-11 rounded-md px-3"
        >
          {tab.label}
        </Button>
      ))}
    </div>
  )
}
