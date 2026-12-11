import { Button } from "@/components/ui/button"

// The tab row at the top of a page, above its cards, copied from BMIRMS
// `records.tsx`: the active tab is a filled button, the others are outlined buttons like the ones beside the CTA.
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
      className="flex flex-wrap gap-2 border-b pb-3"
      role="tablist"
      aria-label={label}
    >
      {tabs.map((tab) => (
        <Button
          key={tab.id}
          type="button"
          role="tab"
          variant={value === tab.id ? "default" : "outline"}
          size="cta"
          aria-selected={value === tab.id}
          onClick={() => onChange(tab.id)}
          className="rounded-md"
        >
          {tab.label}
        </Button>
      ))}
    </div>
  )
}
