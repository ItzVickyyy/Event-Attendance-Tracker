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

/**
 * The strip above the table. With nothing ticked it keeps its height and shows
 * the hint, so ticking a row never moves the table; with rows ticked it shows
 * Export (green), Print (violet) and Clear.
 */
export function SelectionBar({
  count,
  onClear,
  csvName,
  csvRows,
}: {
  count: number
  onClear: () => void
  /** File name for Export; the extension is replaced by `.csv`. */
  csvName: string
  csvRows: () => SelectionCell[][]
}) {
  if (count === 0) {
    return (
      <p
        data-testid="selection-slot"
        className="flex min-h-14 items-center border-b px-4 text-sm text-muted-foreground sm:px-5"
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
        className="selection-bar animate-selection-in flex min-h-14 flex-wrap items-center gap-2 border-b bg-brand/5 px-4 py-1 text-sm sm:px-5"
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
