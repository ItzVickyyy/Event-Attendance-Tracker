import { useCallback, useState } from "react"

/**
 * Click-to-sort for one table (copied from BMIRMS `useSort.ts`). Each sortable
 * column has an accessor that returns the value to compare. Clicking a heading
 * cycles ascending -> descending -> back to the original order. Empty values
 * always go last. It sorts the rows it is given, so a table that pages the
 * whole list in the browser sorts the full list before it is split into pages.
 */
export type SortValue = string | number | null | undefined
export type SortDir = "asc" | "desc"
type SortState = { key: string; dir: SortDir } | null

const collator = new Intl.Collator(undefined, {
  numeric: true,
  sensitivity: "base",
})

const isEmpty = (value: SortValue) =>
  value === null || value === undefined || value === ""

export function useSort<T>(
  rows: T[],
  accessors: Record<string, (row: T) => SortValue>,
) {
  const [state, setState] = useState<SortState>(null)

  const toggle = useCallback((key: string) => {
    setState((current) => {
      if (!current || current.key !== key) return { key, dir: "asc" }
      return current.dir === "asc" ? { key, dir: "desc" } : null
    })
  }, [])

  const accessor = state ? accessors[state.key] : undefined
  let sorted = rows
  if (state && accessor) {
    const sign = state.dir === "asc" ? 1 : -1
    sorted = rows
      .map((row, index) => ({ row, index, value: accessor(row) }))
      .sort((a, b) => {
        const aEmpty = isEmpty(a.value)
        const bEmpty = isEmpty(b.value)
        if (aEmpty || bEmpty) {
          if (aEmpty && bEmpty) return a.index - b.index
          return aEmpty ? 1 : -1
        }
        const order =
          typeof a.value === "number" && typeof b.value === "number"
            ? a.value - b.value
            : collator.compare(String(a.value), String(b.value))
        return order ? order * sign : a.index - b.index
      })
      .map((entry) => entry.row)
  }

  return {
    sorted,
    /** Changes whenever the order changes (use as a pagination reset key). */
    key: state ? `${state.key}:${state.dir}` : "",
    toggle,
    isSortable: (column: string) => column in accessors,
    dirOf: (column: string): SortDir | null =>
      state && state.key === column ? state.dir : null,
    ariaSort: (
      column: string,
    ): "ascending" | "descending" | "none" | undefined => {
      if (!(column in accessors)) return undefined
      if (!state || state.key !== column) return "none"
      return state.dir === "asc" ? "ascending" : "descending"
    },
  }
}

export type SortApi = Pick<
  ReturnType<typeof useSort>,
  "toggle" | "isSortable" | "dirOf" | "ariaSort"
>
