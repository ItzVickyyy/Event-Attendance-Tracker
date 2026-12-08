import { ChevronLeft, ChevronRight } from "lucide-react"
import { useId } from "react"
import { Button } from "@/components/ui/button"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"

// Copied from BMIRMS `TablePagination.tsx`, English text and EAT's Select.
export const PAGE_SIZE_OPTIONS = [10, 25, 50, 100]

type TablePaginationProps = {
  start: number
  end: number
  total: number
  pageIndex: number
  pageCount: number
  onPageChange: (pageIndex: number) => void
  pageSize?: number
  pageSizeOptions?: number[]
  onPageSizeChange?: (pageSize: number) => void
}

export function TablePagination({
  start,
  end,
  total,
  pageIndex,
  pageCount,
  onPageChange,
  pageSize,
  pageSizeOptions = PAGE_SIZE_OPTIONS,
  onPageSizeChange,
}: TablePaginationProps) {
  const pageSizeId = useId()
  // A short list needs no page controls: nothing to page through and no row count to choose.
  const smallestPage = pageSizeOptions.length
    ? Math.min(...pageSizeOptions)
    : (pageSize ?? PAGE_SIZE_OPTIONS[0])
  if (total === 0 || (pageCount <= 1 && total <= smallestPage)) return null

  return (
    <div className="flex flex-col gap-3 border-t px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5 print:hidden">
      <div className="flex flex-wrap items-center gap-3">
        <p className="text-sm text-muted-foreground" aria-live="polite">
          Showing {start}–{end} of {total}
        </p>
        {pageSize !== undefined &&
        pageSizeOptions.length &&
        onPageSizeChange ? (
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <label htmlFor={pageSizeId}>Rows per page</label>
            <Select
              value={`${pageSize}`}
              onValueChange={(value) => onPageSizeChange(Number(value))}
            >
              <SelectTrigger
                id={pageSizeId}
                className="w-24 text-foreground data-[size=default]:h-11"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent side="top">
                {pageSizeOptions.map((option) => (
                  <SelectItem key={option} value={`${option}`}>
                    {option}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        ) : null}
      </div>
      {pageCount > 1 ? (
        <nav
          aria-label="Pagination"
          className="flex items-center justify-end gap-2"
        >
          <Button
            type="button"
            variant="outline"
            className="min-h-11 gap-1 px-3"
            onClick={() => onPageChange(Math.max(0, pageIndex - 1))}
            disabled={pageIndex === 0}
          >
            <ChevronLeft className="size-4" aria-hidden="true" />
            <span className="hidden sm:inline">Previous</span>
            <span className="sr-only sm:hidden">Previous page</span>
          </Button>
          <span
            className="min-w-[100px] text-center text-sm text-muted-foreground"
            aria-current="page"
            aria-live="polite"
          >
            Page {pageIndex + 1} of {pageCount}
          </span>
          <Button
            type="button"
            variant="outline"
            className="min-h-11 gap-1 px-3"
            onClick={() => onPageChange(Math.min(pageCount - 1, pageIndex + 1))}
            disabled={pageIndex >= pageCount - 1}
          >
            <span className="hidden sm:inline">Next</span>
            <span className="sr-only sm:hidden">Next page</span>
            <ChevronRight className="size-4" aria-hidden="true" />
          </Button>
        </nav>
      ) : null}
    </div>
  )
}
