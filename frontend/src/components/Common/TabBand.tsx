import { cn } from "@/lib/utils"

// The curve where the active tab meets the panel below, as in a browser tab.
// It is 11px wide: the last pixel lies over the tab's own side border and hides
// it below the curve, so no stub shows.
function Foot({ side }: { side: "left" | "right" }) {
  return (
    <svg
      viewBox="0 0 11 10"
      aria-hidden="true"
      className={cn(
        "pointer-events-none absolute bottom-0 h-2.5 w-[11px]",
        side === "left" ? "right-full -mr-px" : "left-full -ml-px -scale-x-100",
      )}
    >
      <path
        d="M0 10H11V0H9.5C9.5 5.25 5.25 9.5 0 9.5Z"
        className="fill-primary"
      />
      <path
        d="M0 9.5C5.25 9.5 9.5 5.25 9.5 0"
        fill="none"
        className="stroke-primary"
      />
    </svg>
  )
}

// Browser-style tabs that join the panel placed directly below them.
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
    // -mb-px lays the active tab over the panel's top border, which takes the
    // same color so the two read as one piece.
    <div
      className="relative z-10 -mb-px flex items-end gap-1 px-5 sm:px-7 [&+*]:border-t-2 [&+*]:border-t-primary"
      role="tablist"
      aria-label={label}
    >
      {tabs.map((tab) => {
        const active = value === tab.id
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(tab.id)}
            className={cn(
              "relative min-h-11 flex-1 rounded-t-xl border border-b-0 px-2 text-sm sm:min-w-32 sm:flex-none sm:px-5 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50",
              active
                ? "border-primary bg-primary font-semibold text-primary-foreground"
                : "border-transparent bg-primary/10 font-medium text-brand hover:bg-primary/20",
            )}
          >
            {active ? <Foot side="left" /> : null}
            {tab.label}
            {active ? <Foot side="right" /> : null}
          </button>
        )
      })}
    </div>
  )
}
