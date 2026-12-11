import { useQuery } from "@tanstack/react-query"
import { Download } from "lucide-react"
import { useState } from "react"
import { ClassRepresentativesService } from "@/client"
import { AddClassRepresentative } from "@/components/ClassRepresentatives/AddClassRepresentative"
import {
  type ClassRep,
  columns,
  repKey,
  repSection,
  selection,
} from "@/components/ClassRepresentatives/columns"
import { downloadTemplate } from "@/components/ClassRepresentatives/downloadTemplate"
import { ImportClassRepresentatives } from "@/components/ClassRepresentatives/ImportClassRepresentatives"
import { DataTable } from "@/components/Common/DataTable"
import {
  FilterSearch,
  FilterSelect,
  ResetFiltersButton,
} from "@/components/Common/FilterControls"
import { Button } from "@/components/ui/button"

// The Class Representatives tab of the Accounts page (it was its own page).
// The buttons sit in the page header; the import card and table are the body.
export function ClassRepresentativesActions() {
  return (
    <>
      <Button variant="outline" onClick={downloadTemplate}>
        <Download className="mr-2 size-4" />
        CSV Template
      </Button>
      <AddClassRepresentative />
    </>
  )
}

export function ClassRepresentativesPanel() {
  const reps = useQuery({
    queryKey: ["class-representatives"],
    queryFn: async () =>
      (
        await ClassRepresentativesService.representativesListClassRepresentatives()
      ).data as unknown as { data: ClassRep[] },
  })

  const [search, setSearch] = useState("")
  const [year, setYear] = useState("all")
  const [status, setStatus] = useState("all")
  const all = reps.data?.data ?? []
  const years = [
    ...new Set(all.map((rep) => rep.academic_year).filter(Boolean)),
  ].sort() as string[]
  // Every typed word must appear in the name, email or section.
  const words = search.toLocaleLowerCase().split(/\s+/).filter(Boolean)
  const shown = all.filter((rep) => {
    const text =
      `${rep.full_name} ${rep.email} ${repSection(rep)}`.toLocaleLowerCase()
    return (
      words.every((word) => text.includes(word)) &&
      (year === "all" || rep.academic_year === year) &&
      (status === "all" || rep.is_active === (status === "active"))
    )
  })
  const filtersActive = search !== "" || year !== "all" || status !== "all"

  return (
    <>
      <ImportClassRepresentatives />
      {reps.isError && (
        <Button variant="outline" onClick={() => void reps.refetch()}>
          Retry loading accounts
        </Button>
      )}
      <DataTable
        columns={columns}
        data={shown}
        getRowKey={repKey}
        selection={selection}
        filters={
          <div className="grid min-w-0 gap-3 sm:grid-cols-2 xl:grid-cols-[2fr_repeat(2,minmax(0,1fr))]">
            <FilterSearch
              className="sm:col-span-2 xl:col-span-1"
              ariaLabel="Search class representatives"
              value={search}
              onChange={setSearch}
              placeholder="Name, email or section"
            />
            <FilterSelect
              id="class-reps-year"
              label="Academic Year"
              value={year}
              onChange={setYear}
              options={[
                { value: "all", label: "All academic years" },
                ...years.map((item) => ({ value: item, label: item })),
              ]}
            />
            <FilterSelect
              id="class-reps-status"
              label="Status"
              value={status}
              onChange={setStatus}
              options={[
                { value: "all", label: "All statuses" },
                { value: "active", label: "Active" },
                { value: "inactive", label: "Inactive" },
              ]}
            />
            {filtersActive ? (
              <div className="flex justify-end sm:col-span-full">
                <ResetFiltersButton
                  onClick={() => {
                    setSearch("")
                    setYear("all")
                    setStatus("all")
                  }}
                />
              </div>
            ) : null}
          </div>
        }
        emptyTitle={
          reps.isLoading
            ? "Loading accounts..."
            : reps.isError
              ? "Unable to load accounts"
              : filtersActive
                ? "No matching class representatives"
                : "No class representatives found"
        }
      />
    </>
  )
}
