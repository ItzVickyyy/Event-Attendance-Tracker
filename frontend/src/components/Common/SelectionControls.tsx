import { CircleCheck, Download, Printer, X } from "lucide-react"
import { createPortal } from "react-dom"

import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { printRows, type SelectionCell, saveCsv } from "@/lib/selectionFiles"

// Copied from BMIRMS `SelectionControls.tsx`, English text. Export gives a CSV
// straight away (no file-type dialog); the floating count and the
// green Export / violet Print buttons are the same.

/** The checkbox in a row (`label` = the row's name, for screen readers). */
export function RowCheckbox({
  checked,
  onChange,
  label,
}: {
  checked: boolean
  onChange: () => void
  label: string
}) {
  return (
    <Checkbox
      data-testid="row-select"
      checked={checked}
      onCheckedChange={onChange}
      aria-label={`Select ${label}`}
      className="block size-5"
    />
  )
}

/** The checkbox in the header: selects or clears every row on this page. */
export function PageCheckbox({
  all,
  some,
  onChange,
}: {
  all: boolean
  some: boolean
  onChange: () => void
}) {
  return (
    // `contents`: the label adds no box. Its text shows only in card view (index.css), where the
    // header row is a bar of sort buttons and this one.
    // biome-ignore lint/a11y/noLabelWithoutControl: the checkbox is inside the label
    <label className="contents">
      <Checkbox
        data-testid="page-select"
        checked={all ? true : some ? "indeterminate" : false}
        onCheckedChange={onChange}
        aria-label="Select all rows on this page"
        className="block size-5"
      />
      <span data-page-text className="hidden text-xs font-medium uppercase">
        Select page
      </span>
    </label>
  )
}

// The number of selected rows: a small pill floating over the page, bottom
// centre, click-through, drawn through a portal so nothing can clip it.
function SelectionCount({ count }: { count: number }) {
  return createPortal(
    <div className="pointer-events-none fixed inset-x-0 bottom-5 z-30 flex justify-center px-3">
      <div
        data-testid="selection-count"
        role="status"
        aria-live="polite"
        className="animate-count-in inline-flex items-center gap-2 whitespace-nowrap rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground shadow-lg ring-1 ring-black/10"
      >
        <CircleCheck aria-hidden="true" className="size-4" />
        {count} selected
      </div>
    </div>,
    document.body,
  )
}

// Tailwind needs whole class names. `true` is the BMIRMS 318 rule: the spare
// line is hidden from 1400 px, where the tools sit in the filter row.
const HIDE_FROM: Record<string, string> = {
  true: "min-[1400px]:hidden",
  sm: "sm:hidden",
  lg: "lg:hidden",
  xl: "xl:hidden",
  always: "",
}

/**
 * Tools for the ticked rows: Export (green), Print (violet) and Clear, copied
 * from BMIRMS. `inline` puts them in the table's filter row (or the card
 * header), where they slide in from the right instead of adding a row. Nothing
 * is drawn at count 0, except with `reserveLine`: a short hint line kept where
 * the tools wrap onto their own line, so ticking a row never moves the table.
 * `reserveLine` is `true` (hidden from 1400 px), `"sm"`, `"lg"`, `"xl"` (hidden
 * from that width) or `"always"`.
 */
export function SelectionBar({
  count,
  onClear,
  csvName,
  csvRows,
  inline = false,
  reserveLine = false,
}: {
  count: number
  onClear: () => void
  /** File name for Export; the extension is replaced by `.csv`. */
  csvName: string
  csvRows: () => SelectionCell[][]
  inline?: boolean
  reserveLine?: boolean | "always" | "sm" | "lg" | "xl"
}) {
  if (count === 0) {
    if (!(inline && reserveLine)) return null
    return (
      <p
        data-testid="selection-slot"
        className={`flex min-h-11 items-center px-2 text-sm text-muted-foreground ${HIDE_FROM[String(reserveLine)] ?? ""}`}
      >
        Tick rows to export or print them.
      </p>
    )
  }
  return (
    <>
      <SelectionCount count={count} />
      <section
        data-testid="selection-bar"
        aria-label="Selected rows"
        className={
          inline
            ? "selection-bar animate-selection-in -my-0.5 flex min-h-12 w-full flex-wrap items-center gap-2 rounded-lg bg-brand/5 px-2 py-0.5 text-sm sm:ml-auto sm:w-auto sm:shrink-0 sm:flex-nowrap sm:gap-1 sm:whitespace-nowrap"
            : "selection-bar flex flex-wrap items-center gap-x-3 gap-y-2 border-b bg-brand/5 px-4 py-2 text-sm sm:px-5"
        }
      >
        <Button
          type="button"
          variant="tintGreen"
          size="sm"
          data-testid="selection-export"
          className="min-h-11"
          onClick={() => saveCsv(csvName, csvRows())}
        >
          <Download aria-hidden="true" />
          Export
        </Button>
        <Button
          type="button"
          variant="tintViolet"
          size="sm"
          data-testid="selection-print"
          className="min-h-11"
          onClick={() => printRows(document.title.split(" - ")[0], csvRows())}
        >
          <Printer aria-hidden="true" />
          Print
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="min-h-11"
          onClick={onClear}
        >
          <X aria-hidden="true" />
          Clear
        </Button>
      </section>
    </>
  )
}
