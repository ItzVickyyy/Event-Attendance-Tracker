import { EllipsisVertical } from "lucide-react"
import type { ReactNode } from "react"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"

// The Actions column of a table, copied from BMIRMS `Common/RowActions.tsx` (no i18n):
// labelled solid colour buttons, right-aligned, and a square "⋮" menu for the rest.
// Every button keeps a `title` (Playwright finds them with getByTitle).
export type RowActionItem = {
  label: string
  onSelect: () => void
  destructive?: boolean
  hidden?: boolean
  disabled?: boolean
  title?: string
  icon?: ReactNode
}

export type RowAction = {
  label: string
  onSelect: () => void
  variant?:
    | "default"
    | "outline"
    | "secondary"
    | "tintBlue"
    | "tintGreen"
    | "tintTeal"
    | "tintAmber"
    | "tintRose"
    | "tintViolet"
  disabled?: boolean
  title?: string
  /** Spoken name when the visible label is too short on its own. */
  ariaLabel?: string
  icon?: ReactNode
}

type RowActionsProps = {
  name: string
  actions?: RowAction[]
  items?: RowActionItem[]
  className?: string
  /** Small buttons (32px) for tables whose rows match the Activity Log rows. */
  compact?: boolean
}

/** A disabled button ignores the mouse, so its reason shows as a tooltip on a focusable wrapper. */
function ActionButton({
  action,
  compact,
}: {
  action: RowAction
  compact?: boolean
}) {
  const showReason = Boolean(action.disabled && action.title)
  const button = (
    <Button
      type="button"
      size="sm"
      variant={action.variant ?? "outline"}
      onClick={action.onSelect}
      disabled={action.disabled}
      title={showReason ? undefined : (action.title ?? action.label)}
      aria-label={action.ariaLabel}
      className={compact ? "min-h-8" : "min-h-11"}
    >
      {action.icon}
      {action.label}
    </Button>
  )
  if (!showReason) return button
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span
          // biome-ignore lint/a11y/noNoninteractiveTabindex: a disabled button cannot take focus or hover, so its wrapper does, to show the reason
          tabIndex={0}
          className="inline-flex cursor-not-allowed rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          {button}
        </span>
      </TooltipTrigger>
      <TooltipContent side="top" sideOffset={6} className="max-w-56">
        {action.title}
      </TooltipContent>
    </Tooltip>
  )
}

export function RowActions({
  name,
  actions = [],
  items = [],
  className = "",
  compact,
}: RowActionsProps) {
  const visibleItems = items.filter((item) => !item.hidden)
  return (
    <div className={`flex items-center justify-end gap-2 ${className}`}>
      {actions.map((action) => (
        <ActionButton key={action.label} action={action} compact={compact} />
      ))}
      {visibleItems.length > 0 ? (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              type="button"
              variant="tintMore"
              size="icon"
              className={compact ? "size-8" : "size-11"}
              title="More actions"
              aria-label={`More actions for ${name}`}
            >
              <EllipsisVertical aria-hidden="true" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {visibleItems.map((item) => (
              <DropdownMenuItem
                key={item.label}
                disabled={item.disabled}
                variant={item.destructive ? "destructive" : "default"}
                title={item.title ?? item.label}
                onSelect={item.onSelect}
              >
                {item.icon}
                {item.label}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      ) : items.length > 0 ? (
        <span
          aria-hidden="true"
          className={compact ? "size-8 shrink-0" : "size-11 shrink-0"}
        />
      ) : null}
    </div>
  )
}
