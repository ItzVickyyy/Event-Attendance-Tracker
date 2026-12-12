import type { ColumnDef, Table } from "@tanstack/react-table"
import { Pencil, Save } from "lucide-react"
import type { UserRole } from "@/client"
import { PersonCell } from "@/components/Common/PersonCell"
import { RowActions } from "@/components/Common/RowActions"
import {
  badgeTone,
  roleStyles,
  statusTone,
} from "@/components/Common/statusStyles"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { cn } from "@/lib/utils"
import { type OfficerUser, roleLabel, superAdminAccountRoles } from "./shared"

/** The access values a row shows: saved ones, with unsaved changes on top. */
export type Access = { role: UserRole; active: boolean; scan: boolean }

export type AccountsMeta = {
  currentUserId?: string
  isSuperAdmin: boolean
  saving: boolean
  access: (user: OfficerUser) => Access
  change: (id: string, patch: Partial<Access>) => void
  save: (user: OfficerUser) => void
  edit: (user: OfficerUser) => void
}

export function editableRoles(
  user: OfficerUser,
  isSuperAdmin: boolean,
): UserRole[] {
  if (isSuperAdmin) return [...superAdminAccountRoles, "class_representative"]
  return user.role === "class_representative"
    ? ["student", "class_representative"]
    : ["student"]
}

type CellProps = { user: OfficerUser; table: Table<OfficerUser> }

function rowState({ user, table }: CellProps) {
  const meta = table.options.meta as AccountsMeta
  const isSelf = user.id === meta.currentUserId
  const isProtected = user.role === "admin" || user.role === "super_admin"
  const canEdit = meta.isSuperAdmin || (!isProtected && !isSelf)
  return { meta, isSelf, canEdit, access: meta.access(user) }
}

function RoleCell(props: CellProps) {
  const { meta, canEdit, access } = rowState(props)
  const isAdmin = access.role === "super_admin" || access.role === "admin"
  return (
    <Select
      value={access.role}
      onValueChange={(value) =>
        meta.change(props.user.id, { role: value as UserRole })
      }
      disabled={!canEdit}
    >
      <SelectTrigger
        className={cn(
          "w-[190px]",
          isAdmin ? roleStyles.admin : roleStyles.staff,
        )}
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {editableRoles(props.user, meta.isSuperAdmin).map((item) => (
          <SelectItem key={item} value={item}>
            {roleLabel(item)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

function ActiveCell(props: CellProps) {
  const { meta, isSelf, canEdit, access } = rowState(props)
  return (
    <Button
      size="sm"
      variant="outline"
      className={statusTone(access.active ? "completed" : "inactive")}
      onClick={() => meta.change(props.user.id, { active: !access.active })}
      disabled={!canEdit || isSelf}
      title={isSelf ? "You cannot deactivate your own account" : undefined}
    >
      {access.active ? "Active" : "Inactive"}
    </Button>
  )
}

function ScanCell(props: CellProps) {
  const { meta, canEdit, access } = rowState(props)
  return (
    <Button
      size="sm"
      variant="outline"
      className={statusTone(access.scan ? "completed" : "inactive")}
      onClick={() => meta.change(props.user.id, { scan: !access.scan })}
      disabled={!canEdit}
    >
      {access.scan ? "Allowed" : "Denied"}
    </Button>
  )
}

function ActionsCell(props: CellProps) {
  const { meta, canEdit } = rowState(props)
  return (
    <RowActions
      name={props.user.full_name || props.user.email}
      actions={[
        {
          label: "Save access",
          title: "Save access",
          variant: "tintGreen",
          icon: <Save aria-hidden="true" />,
          onSelect: () => meta.save(props.user),
          disabled: meta.saving || !canEdit,
        },
        {
          label: "Edit",
          title: "Edit user",
          variant: "tintBlue",
          icon: <Pencil aria-hidden="true" />,
          onSelect: () => meta.edit(props.user),
          disabled: !canEdit,
        },
      ]}
    />
  )
}

export function getColumns(
  isSuperAdmin: boolean,
  positionName: (id?: string | null) => string,
): ColumnDef<OfficerUser>[] {
  return [
    {
      accessorKey: "full_name",
      header: "Name",
      cell: ({ row, table }) => (
        <PersonCell
          name={row.original.full_name}
          id={row.original.student_number}
          email={row.original.email}
          badge={
            row.original.id ===
            (table.options.meta as AccountsMeta).currentUserId ? (
              <Badge variant="outline" className={badgeTone.blue}>
                You
              </Badge>
            ) : undefined
          }
        />
      ),
    },
    {
      accessorKey: "role",
      header: "Role",
      cell: ({ row, table }) => <RoleCell user={row.original} table={table} />,
    },
    {
      id: "position",
      header: "Position",
      accessorFn: (user) => positionName(user.position_id),
      cell: ({ row }) => positionName(row.original.position_id) || "—",
    },
    {
      accessorKey: "is_active",
      header: "Active",
      cell: ({ row, table }) => (
        <ActiveCell user={row.original} table={table} />
      ),
    },
    ...(isSuperAdmin
      ? [
          {
            accessorKey: "can_scan",
            header: "Scanner",
            cell: ({ row, table }) => (
              <ScanCell user={row.original} table={table} />
            ),
          } satisfies ColumnDef<OfficerUser>,
        ]
      : []),
    {
      id: "actions",
      header: "Actions",
      cell: ({ row, table }) => (
        <ActionsCell user={row.original} table={table} />
      ),
    },
  ]
}
