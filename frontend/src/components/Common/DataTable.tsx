import {
  type ColumnDef,
  flexRender,
  getCoreRowModel,
  getPaginationRowModel,
  useReactTable,
} from "@tanstack/react-table"
import type { LucideIcon } from "lucide-react"
import type { ReactNode } from "react"
import { useMemo } from "react"
import { EmptyState } from "@/components/Common/FeedbackState"
import {
  PageCheckbox,
  RowCheckbox,
  SelectionBar,
} from "@/components/Common/SelectionControls"
import { SortLabel } from "@/components/Common/SortLabel"
import { TablePagination } from "@/components/Common/TablePagination"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { cardTable } from "@/lib/cardTable"
import type { SelectionCell } from "@/lib/selectionFiles"
import { useRowSelection } from "@/lib/useRowSelection"
import { type SortValue, useSort } from "@/lib/useSort"
import { cn } from "@/lib/utils"

// Looks like BMIRMS `DataTable.tsx`: flush table in a card, sticky Actions
// column, empty state under the table, BMIRMS pagination, click-to-sort
// headings and the card layout on a narrow box (`lib/cardTable.ts`): each cell
// is labelled with its column's text `header`, the first cell is the card's
// title line, Actions comes last. A column sorts when it has an `accessorKey`
// or `accessorFn` and a plain text `header`; set `enableSorting: false` on it
// to opt out. Actions (no accessor) never sorts. Pass `selection` for BMIRMS
// batch selection: a checkbox column, "select page", and Export (CSV) / Print
// of the ticked rows (`SelectionControls.tsx`). Pass `manual` when the server
// pages the list: `data` is then only the current page, the table shows it
// whole, sorting orders that page only, and ticks are dropped when the page
// changes (the other pages' rows are not known here). Pass `allRows` to list
// every row with no pagination.
type SortableColumn = {
  id?: string
  accessorKey?: unknown
  accessorFn?: (row: never, index: number) => unknown
  header?: unknown
  enableSorting?: boolean
}

function toSortValue(value: unknown): SortValue {
  if (value === null || value === undefined) return value
  if (typeof value === "string" || typeof value === "number") return value
  if (typeof value === "boolean") return value ? 1 : 0
  if (value instanceof Date) return value.getTime()
  return undefined
}

function readPath(row: unknown, path: string): unknown {
  let current = row
  for (const part of path.split(".")) {
    if (current === null || typeof current !== "object") return undefined
    current = (current as Record<string, unknown>)[part]
  }
  return current
}

function buildAccessors<TData, TValue>(columns: ColumnDef<TData, TValue>[]) {
  const accessors: Record<string, (row: TData) => SortValue> = {}
  for (const column of columns as unknown as SortableColumn[]) {
    if (column.enableSorting === false || typeof column.header !== "string") {
      continue
    }
    if (typeof column.accessorKey === "string") {
      const key = column.accessorKey
      accessors[column.id ?? key.replace(/\./g, "_")] = (row) =>
        toSortValue(readPath(row, key))
    } else if (column.accessorFn && column.id) {
      const read = column.accessorFn as (row: TData, index: number) => unknown
      accessors[column.id] = (row) => toSortValue(read(row, 0))
    }
  }
  return accessors
}

interface ManualPaging {
  /** Rows on the server, all pages. */
  total: number
  pageIndex: number
  pageSize: number
  onPageChange: (pageIndex: number) => void
  /** Leave out to keep the page size fixed (no "Rows per page"). */
  onPageSizeChange?: (pageSize: number) => void
}

interface DataTableProps<TData, TValue> {
  columns: ColumnDef<TData, TValue>[]
  data: TData[]
  manual?: ManualPaging
  /** Show every row: no pages, "Rows per page" or row count. */
  allRows?: boolean
  /** Card layout (phones) only: id of the column that leads each card. Leave out to use the first column. */
  cardTitle?: string
  emptyTitle?: string
  emptyDescription?: string
  /** Optional next step under the empty text, e.g. a "Reset filters" button. */
  emptyAction?: ReactNode
  /** BMIRMS card header band and filter band. */
  title?: string
  description?: string
  /** Small icon tile at the left of the title. */
  icon?: LucideIcon
  filters?: ReactNode
  /** Tab band (`TabBand`) between the header band and the filter band. */
  tabs?: ReactNode
  /** Loading, error or similar: shown under the header band instead of the table, so the filters stay. */
  state?: ReactNode
  getRowKey?: (row: TData) => string
  /** Read by cells as `table.options.meta`: state that changes while the columns stay the same. */
  meta?: object
  selection?: {
    getRowId: (row: TData) => string
    getRowLabel: (row: TData) => string
    csvName: string
    /** The first row is the headings. */
    csvRows: (rows: TData[]) => SelectionCell[][]
  }
}

export function DataTable<TData, TValue>({
  columns,
  data,
  manual,
  allRows,
  cardTitle,
  emptyTitle,
  emptyDescription,
  emptyAction,
  selection,
  title,
  description,
  icon: Icon,
  filters,
  tabs,
  state,
  getRowKey,
  meta,
}: DataTableProps<TData, TValue>) {
  const sort = useSort(data, buildAccessors(columns))
  // `sorted` is a new array on every render while a sort is active; the table
  // must only see a new one when the data or the chosen order changes.
  // biome-ignore lint/correctness/useExhaustiveDependencies: see above.
  const rows = useMemo(() => sort.sorted, [data, sort.key])
  const table = useReactTable({
    data: rows,
    columns,
    meta,
    ...(getRowKey ? { getRowId: getRowKey } : {}),
    getCoreRowModel: getCoreRowModel(),
    ...(manual || allRows
      ? {}
      : { getPaginationRowModel: getPaginationRowModel() }),
    initialState: { pagination: { pageIndex: 0, pageSize: 10 } },
  })
  const { pageIndex, pageSize } = table.getState().pagination
  const pageRows = table.getRowModel().rows.map((row) => row.original)
  const pick = useRowSelection(
    pageRows,
    (row) => selection?.getRowId(row) ?? "",
    selection && !manual ? data.map(selection.getRowId) : undefined,
  )
  const pageCount = manual
    ? Math.max(1, Math.ceil(manual.total / manual.pageSize))
    : table.getPageCount()
  const shownPageIndex = manual ? manual.pageIndex : pageIndex
  const shownPageSize = manual ? manual.pageSize : pageSize
  const total = manual ? manual.total : data.length

  // The ticked-rows tools sit inline in the header band's filter row (or its
  // title row), as in BMIRMS, so ticking a row adds no row of its own.
  const selectionTools = (reserveLine: true | "sm" | "always") =>
    selection && !state ? (
      <SelectionBar
        inline
        reserveLine={reserveLine}
        count={pick.count}
        onClear={pick.clear}
        csvName={selection.csvName}
        csvRows={() => selection.csvRows(pick.pick(data))}
      />
    ) : null

  return (
    <div className="flex min-w-0 flex-col overflow-hidden rounded-xl border bg-card shadow-sm">
      {tabs}
      {title || filters ? (
        <div className="flex flex-col gap-3 border-b p-4 sm:p-5">
          {title ? (
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <div className="flex items-center gap-3">
                {Icon ? (
                  <div className="rounded-lg bg-brand/10 p-2.5 text-brand">
                    <Icon className="size-5" aria-hidden="true" />
                  </div>
                ) : null}
                <div>
                  <h2 className="font-semibold tracking-tight">{title}</h2>
                  {description ? (
                    <p className="mt-1 text-sm text-muted-foreground">
                      {description}
                    </p>
                  ) : null}
                </div>
              </div>
              {!filters ? selectionTools("sm") : null}
            </div>
          ) : null}
          {filters ? (
            <div className="flex flex-col gap-3 min-[1400px]:flex-row min-[1400px]:items-end">
              <div className="min-w-0 min-[1400px]:flex-1">{filters}</div>
              {selectionTools(true)}
            </div>
          ) : null}
        </div>
      ) : selection && !state ? (
        <div className="flex border-b px-4 py-2 sm:px-5">
          {selectionTools("always")}
        </div>
      ) : null}
      {state ? (
        state
      ) : (
        <>
          <Table
            containerClassName={cn("rounded-none border-0", cardTable.box)}
            className={cardTable.table}
          >
            <TableHeader className={cardTable.head}>
              {table.getHeaderGroups().map((headerGroup) => (
                <TableRow key={headerGroup.id} className="hover:bg-transparent">
                  {selection ? (
                    <TableHead className="w-11 pl-5 pr-0">
                      <PageCheckbox
                        all={pick.allOnPage}
                        some={pick.someOnPage}
                        onChange={pick.togglePage}
                      />
                    </TableHead>
                  ) : null}
                  {headerGroup.headers.map((header) => (
                    <TableHead
                      key={header.id}
                      aria-sort={sort.ariaSort(header.column.id)}
                      className={
                        header.column.id === "actions"
                          ? "sticky right-0 bg-muted sticky-head-cell"
                          : undefined
                      }
                    >
                      {header.isPlaceholder ? null : sort.isSortable(
                          header.column.id,
                        ) ? (
                        <SortLabel
                          sort={sort}
                          column={header.column.id}
                          label={header.column.columnDef.header as string}
                        />
                      ) : header.column.id === "actions" ? (
                        // Only the label is centred, as BMIRMS; the buttons keep their place.
                        <span className="block text-center">
                          {flexRender(
                            header.column.columnDef.header,
                            header.getContext(),
                          )}
                        </span>
                      ) : (
                        flexRender(
                          header.column.columnDef.header,
                          header.getContext(),
                        )
                      )}
                    </TableHead>
                  ))}
                </TableRow>
              ))}
            </TableHeader>
            <TableBody className={cardTable.body}>
              {table.getRowModel().rows.map((row) => (
                <TableRow
                  key={row.id}
                  className={cn(
                    "hover:bg-muted",
                    cardTable.row,
                    // Table mode: every row is 60px tall at least (the Attendance Records height); 44px action buttons fit.
                    // Card mode (phones) must not get a fixed height: the flex card has to grow, or cards overlap.
                    "@min-[59rem]/cards:h-[3.75rem]",
                    selection && cardTable.selectRow,
                  )}
                >
                  {selection ? (
                    <TableCell
                      className={cn("w-11 pl-5 pr-0", cardTable.select)}
                    >
                      <RowCheckbox
                        checked={pick.isSelected(
                          selection.getRowId(row.original),
                        )}
                        onChange={() =>
                          pick.toggle(selection.getRowId(row.original))
                        }
                        label={selection.getRowLabel(row.original)}
                      />
                    </TableCell>
                  ) : null}
                  {row.getVisibleCells().map((cell, index) => {
                    const header = cell.column.columnDef.header
                    const label =
                      typeof header === "string" ? header : undefined
                    const isTitle = cardTitle
                      ? cell.column.id === cardTitle
                      : index === 0
                    return (
                      <TableCell
                        key={cell.id}
                        data-label={isTitle ? undefined : label}
                        className={
                          cell.column.id === "actions"
                            ? cn(
                                "sticky right-0 bg-card row-hover-cell sticky-edge",
                                "py-2",
                                cardTable.actions,
                              )
                            : isTitle
                              ? cn(
                                  cardTable.full,
                                  index > 0 && cardTable.titleFirst,
                                  selection && cardTable.selectName,
                                )
                              : label
                                ? cardTable.labelled
                                : cardTable.cell
                        }
                      >
                        {flexRender(
                          cell.column.columnDef.cell,
                          cell.getContext(),
                        )}
                      </TableCell>
                    )
                  })}
                </TableRow>
              ))}
            </TableBody>
          </Table>
          {table.getRowModel().rows.length === 0 ? (
            <EmptyState
              title={emptyTitle ?? "No results found"}
              description={
                emptyDescription ?? "There are no records to display."
              }
              action={emptyAction}
            />
          ) : null}
          {allRows ? null : (
            <TablePagination
              start={shownPageIndex * shownPageSize + 1}
              end={Math.min((shownPageIndex + 1) * shownPageSize, total)}
              total={total}
              pageIndex={shownPageIndex}
              pageCount={pageCount}
              onPageChange={manual ? manual.onPageChange : table.setPageIndex}
              pageSize={shownPageSize}
              onPageSizeChange={
                manual
                  ? manual.onPageSizeChange
                  : (size) => table.setPageSize(size)
              }
            />
          )}
        </>
      )}
    </div>
  )
}
