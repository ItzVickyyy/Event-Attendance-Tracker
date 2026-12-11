import type { ColumnDef } from "@tanstack/react-table"
import { statusStyles } from "@/components/Common/statusStyles"
import { Badge } from "@/components/ui/badge"

export type ClassRep = {
  id: string
  assignment_id?: string | null
  full_name: string
  email: string
  program_code?: string | null
  section_name?: string | null
  academic_year?: string | null
  is_active: boolean
}

export const repKey = (rep: ClassRep) =>
  `${rep.id}-${rep.assignment_id ?? "none"}`
export const repSection = (rep: ClassRep) =>
  rep.program_code ? `${rep.program_code} ${rep.section_name}` : "Unassigned"

export const columns: ColumnDef<ClassRep>[] = [
  {
    id: "name",
    header: "Name",
    accessorFn: (rep) => rep.full_name || rep.email,
    cell: ({ row }) => (
      <div>
        <p className="font-semibold">
          {row.original.full_name || row.original.email}
        </p>
        {row.original.full_name ? (
          <p className="text-xs text-muted-foreground">{row.original.email}</p>
        ) : null}
      </div>
    ),
  },
  {
    id: "section",
    header: "Section",
    accessorFn: repSection,
    cell: ({ row }) => repSection(row.original),
  },
  {
    accessorKey: "academic_year",
    header: "Academic Year",
    cell: ({ row }) => row.original.academic_year ?? "—",
  },
  {
    accessorKey: "is_active",
    header: "Status",
    cell: ({ row }) => (
      <Badge
        variant="outline"
        className={statusStyles[row.original.is_active ? "Active" : "Inactive"]}
      >
        {row.original.is_active ? "Active" : "Inactive"}
      </Badge>
    ),
  },
]

export const selection = {
  getRowId: repKey,
  getRowLabel: (rep: ClassRep) => rep.full_name || rep.email,
  csvName: "class-representatives",
  csvRows: (rows: ClassRep[]) => [
    ["Name", "Email", "Section", "Academic Year", "Status"],
    ...rows.map((r) => [
      r.full_name,
      r.email,
      repSection(r),
      r.academic_year ?? "",
      r.is_active ? "Active" : "Inactive",
    ]),
  ],
}
