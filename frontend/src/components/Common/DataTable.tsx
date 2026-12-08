import {
  type ColumnDef,
  flexRender,
  getCoreRowModel,
  getPaginationRowModel,
  useReactTable,
} from "@tanstack/react-table"
import { useMemo } from "react"
import { EmptyState } from "@/components/Common/FeedbackState"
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
import { type SortValue, useSort } from "@/lib/useSort"

// Looks like BMIRMS `DataTable.tsx`: flush table in a card, sticky Actions
// column, empty state under the table, BMIRMS pagination and click-to-sort
// headings. A column sorts when it has an `accessorKey` or `accessorFn` and a
// plain text `header`; set `enableSorting: false` on it to opt out. Actions
// (no accessor) never sorts.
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

interface DataTableProps<TData, TValue> {
  columns: ColumnDef<TData, TValue>[]
  data: TData[]
  emptyTitle?: string
  emptyDescription?: string
}

export function DataTable<TData, TValue>({
  columns,
  data,
  emptyTitle,
  emptyDescription,
}: DataTableProps<TData, TValue>) {
  const sort = useSort(data, buildAccessors(columns))
  // `sorted` is a new array on every render while a sort is active; the table
  // must only see a new one when the data or the chosen order changes.
  // biome-ignore lint/correctness/useExhaustiveDependencies: see above.
  const rows = useMemo(() => sort.sorted, [data, sort.key])
  const table = useReactTable({
    data: rows,
    columns,
    getCoreRowModel: getCoreRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    initialState: { pagination: { pageIndex: 0, pageSize: 10 } },
  })
  const { pageIndex, pageSize } = table.getState().pagination

  return (
    <div className="flex min-w-0 flex-col overflow-hidden rounded-lg border bg-card">
      <Table containerClassName="rounded-none border-0">
        <TableHeader>
          {table.getHeaderGroups().map((headerGroup) => (
            <TableRow key={headerGroup.id} className="hover:bg-transparent">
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
        <TableBody>
          {table.getRowModel().rows.map((row) => (
            <TableRow key={row.id} className="hover:bg-muted">
              {row.getVisibleCells().map((cell) => (
                <TableCell
                  key={cell.id}
                  className={
                    cell.column.id === "actions"
                      ? "sticky right-0 bg-card row-hover-cell sticky-edge"
                      : undefined
                  }
                >
                  {flexRender(cell.column.columnDef.cell, cell.getContext())}
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
      {table.getRowModel().rows.length === 0 ? (
        <EmptyState
          title={emptyTitle ?? "No results found"}
          description={emptyDescription ?? "There are no records to display."}
        />
      ) : null}
      <TablePagination
        start={pageIndex * pageSize + 1}
        end={Math.min((pageIndex + 1) * pageSize, data.length)}
        total={data.length}
        pageIndex={pageIndex}
        pageCount={table.getPageCount()}
        onPageChange={table.setPageIndex}
        pageSize={pageSize}
        onPageSizeChange={(size) => table.setPageSize(size)}
      />
    </div>
  )
}
