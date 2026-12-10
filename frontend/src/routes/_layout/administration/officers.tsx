import { useQuery } from "@tanstack/react-query"
import { createFileRoute } from "@tanstack/react-router"
import type { ColumnDef } from "@tanstack/react-table"
import { useState } from "react"
import { UsersService } from "@/client"
import { DataTable } from "@/components/Common/DataTable"
import {
  FilterSearch,
  FilterSelect,
  ResetFiltersButton,
} from "@/components/Common/FilterControls"
import { statusTone } from "@/components/Common/statusStyles"
import { AddAccount } from "@/components/Users/AddAccount"
import { ManagePositions } from "@/components/Users/ManagePositions"
import type { OfficerUser } from "@/components/Users/shared"
import { useOfficerPositions } from "@/components/Users/useOfficerPositions"
import { Badge } from "@/components/ui/badge"
import useAuth from "@/hooks/useAuth"

export const Route = createFileRoute("/_layout/administration/officers")({
  component: Officers,
  head: () => ({
    meta: [{ title: "Officers - Event Attendance Tracker" }],
  }),
})

const STATUSES = [
  { value: "all", label: "All statuses" },
  { value: "active", label: "Active" },
  { value: "inactive", label: "Inactive" },
] as const

// The officers of the council: accounts that hold an officer position, in
// council order. Accounts and access are changed on the User Accounts page.
function Officers() {
  const { user: currentUser } = useAuth()
  const isSuperAdmin = Boolean(
    currentUser?.is_superuser || currentUser?.role === "super_admin",
  )
  const [search, setSearch] = useState("")
  const [position, setPosition] = useState("all")
  const [status, setStatus] = useState("all")
  const { positions } = useOfficerPositions()

  const query = useQuery({
    queryKey: ["admin-users", "officers"],
    queryFn: async () =>
      (await UsersService.readUsers({ query: { skip: 0, limit: 1000 } })).data,
  })

  const order = (id?: string | null) => {
    const index = positions.findIndex((item) => item.id === id)
    return index < 0 ? positions.length : index
  }
  const positionName = (id?: string | null) =>
    positions.find((item) => item.id === id)?.name ?? "—"

  const officers = ((query.data?.data ?? []) as OfficerUser[])
    .filter((user) => user.position_id)
    .sort((a, b) => order(a.position_id) - order(b.position_id))

  const words = search.toLowerCase().split(/\s+/).filter(Boolean)
  const filtered = officers.filter((user) => {
    if (position !== "all" && user.position_id !== position) return false
    if (status === "active" && !user.is_active) return false
    if (status === "inactive" && user.is_active) return false
    if (words.length === 0) return true
    const text =
      `${user.full_name ?? ""} ${user.email} ${user.student_number ?? ""} ${positionName(user.position_id)}`.toLowerCase()
    return words.every((word) => text.includes(word))
  })
  const hasFilters = search !== "" || position !== "all" || status !== "all"
  const reset = () => {
    setSearch("")
    setPosition("all")
    setStatus("all")
  }

  const columns: ColumnDef<OfficerUser>[] = [
    {
      id: "name",
      header: "Name",
      accessorFn: (user) => user.full_name || user.email,
      cell: ({ row }) => (
        <div>
          <p className="font-medium">
            {row.original.full_name || row.original.email}
          </p>
          {row.original.student_number ? (
            <p className="text-xs text-muted-foreground">
              {row.original.student_number}
            </p>
          ) : null}
        </div>
      ),
    },
    {
      id: "position",
      header: "Position",
      accessorFn: (user) => positionName(user.position_id),
      cell: ({ row }) => positionName(row.original.position_id),
    },
    { accessorKey: "email", header: "Email" },
    {
      id: "status",
      header: "Status",
      accessorFn: (user) => (user.is_active ? "Active" : "Inactive"),
      cell: ({ row }) => {
        const label = row.original.is_active ? "Active" : "Inactive"
        return (
          <Badge variant="outline" className={statusTone(label)}>
            {label}
          </Badge>
        )
      },
    },
  ]

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
          Officers
        </h1>
        <div className="flex flex-wrap gap-2">
          {isSuperAdmin ? <ManagePositions /> : null}
          <AddAccount isSuperAdmin={isSuperAdmin} />
        </div>
      </div>
      <DataTable
        columns={columns}
        data={filtered}
        getRowKey={(user) => user.id}
        filters={
          <div className="grid min-w-0 gap-3 sm:grid-cols-2 xl:grid-cols-[2fr_repeat(2,minmax(0,1fr))]">
            <FilterSearch
              className="sm:col-span-2 xl:col-span-1"
              ariaLabel="Search officers"
              value={search}
              onChange={setSearch}
              placeholder="Name, email, student ID or position"
            />
            <FilterSelect
              id="officers-position-filter"
              label="Position"
              value={position}
              onChange={setPosition}
              options={[
                { value: "all", label: "All positions" },
                ...positions.map((item) => ({
                  value: item.id,
                  label: item.name,
                })),
              ]}
            />
            <FilterSelect
              id="officers-status-filter"
              label="Status"
              value={status}
              onChange={setStatus}
              options={STATUSES}
            />
          </div>
        }
        emptyTitle={
          query.isLoading
            ? "Loading officers..."
            : query.isError
              ? "Unable to load officers"
              : hasFilters
                ? "No officers found"
                : "No officers yet"
        }
        emptyDescription={
          hasFilters
            ? "Try other words, or clear the filters."
            : "Add an account with an officer position to list it here."
        }
        emptyAction={
          hasFilters ? <ResetFiltersButton onClick={reset} /> : undefined
        }
      />
    </div>
  )
}
