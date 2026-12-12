import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { createFileRoute } from "@tanstack/react-router"
import { useEffect, useMemo, useState } from "react"
import { toast } from "sonner"
import { type UserRole, UsersService } from "@/client"
import {
  ClassRepresentativesActions,
  ClassRepresentativesPanel,
} from "@/components/ClassRepresentatives/ClassRepresentativesTab"
import { DataTable } from "@/components/Common/DataTable"
import {
  FilterSearch,
  ResetFiltersButton,
} from "@/components/Common/FilterControls"
import { TabBand } from "@/components/Common/TabBand"
import { AddAccount } from "@/components/Users/AddAccount"
import {
  type Access,
  type AccountsMeta,
  editableRoles,
  getColumns,
} from "@/components/Users/columns"
import { EditAccount } from "@/components/Users/EditAccount"
import { ImportAccounts } from "@/components/Users/ImportAccounts"
import { ManagePositions } from "@/components/Users/ManagePositions"
import { type OfficerUser, roleLabel } from "@/components/Users/shared"
import { useOfficerPositions } from "@/components/Users/useOfficerPositions"
import { Card, CardContent } from "@/components/ui/card"
import useAuth from "@/hooks/useAuth"
import { errorMessage } from "@/lib/errorMessage"

export const Route = createFileRoute("/_layout/administration/users")({
  component: UserAccounts,
})

const TAB_KEY = "accounts-page-tab"

const TABS = [
  { id: "users", label: "Users" },
  { id: "class-representatives", label: "Class Representatives" },
] as const
type Tab = (typeof TABS)[number]["id"]

function readSavedTab(): Tab {
  try {
    return sessionStorage.getItem(TAB_KEY) === "class-representatives"
      ? "class-representatives"
      : "users"
  } catch {
    return "users"
  }
}

function UserAccounts() {
  const qc = useQueryClient()
  const { user: currentUser } = useAuth()
  const isSuperAdmin = Boolean(
    currentUser?.is_superuser || currentUser?.role === "super_admin",
  )
  // Class Representatives is only for Super Admins, as its sidebar item was.
  const [savedTab, setSavedTab] = useState<Tab>(readSavedTab)
  const tab: Tab = isSuperAdmin ? savedTab : "users"
  const changeTab = (next: Tab) => {
    setSavedTab(next)
    try {
      sessionStorage.setItem(TAB_KEY, next)
    } catch {
      // Storage may be unavailable; the tab still changes.
    }
  }
  const [q, setQ] = useState("")
  const [debouncedQ, setDebouncedQ] = useState("")
  // Unsaved role, Active and Scanner changes, by account id.
  const [drafts, setDrafts] = useState<Record<string, Partial<Access>>>({})
  const [editing, setEditing] = useState<{ id: string; role: UserRole } | null>(
    null,
  )

  useEffect(() => {
    const timeout = window.setTimeout(() => setDebouncedQ(q.trim()), 250)
    return () => window.clearTimeout(timeout)
  }, [q])

  const query = useQuery({
    queryKey: ["admin-users", debouncedQ],
    queryFn: async () =>
      (
        await UsersService.readUsers({
          query: { skip: 0, limit: 1000, search: debouncedQ },
        })
      ).data,
  })
  const users = query.data?.data ?? []
  const { positions } = useOfficerPositions()
  const positionName = (id?: string | null) =>
    positions.find((position) => position.id === id)?.name ?? "—"
  // Columns must stay the same between renders, or every cell is remounted.
  const positionKey = positions.map((p) => `${p.id}:${p.name}`).join()
  // biome-ignore lint/correctness/useExhaustiveDependencies: see above.
  const columns = useMemo(
    () => getColumns(isSuperAdmin, positionName),
    [isSuperAdmin, positionKey],
  )

  const refresh = () => void qc.invalidateQueries({ queryKey: ["admin-users"] })
  const mutation = useMutation({
    meta: { skipGlobalInvalidation: true },
    mutationFn: ({
      id,
      body,
    }: {
      id: string
      body: Parameters<typeof UsersService.updateUser>[0]["body"]
    }) => UsersService.updateUser({ path: { user_id: id }, body }),
    onSuccess: () => {
      toast.success("Account updated")
      refresh()
    },
    onError: (error) =>
      toast.error(errorMessage(error, "Unable to update account")),
  })

  const access = (user: OfficerUser): Access => ({
    role: user.role ?? "student",
    active: Boolean(user.is_active),
    scan: Boolean(user.can_scan),
    ...drafts[user.id],
  })
  const change = (id: string, patch: Partial<Access>) =>
    setDrafts((all) => ({ ...all, [id]: { ...all[id], ...patch } }))
  const clearDraft = (id: string) =>
    setDrafts(({ [id]: _removed, ...rest }) => rest)

  const save = (user: OfficerUser) => {
    const { role, active, scan } = access(user)
    if (
      isSuperAdmin &&
      role === "class_representative" &&
      user.role !== "class_representative"
    ) {
      setEditing({ id: user.id, role })
      toast.info(
        "Choose an academic year and section to assign this account as a Class Representative.",
      )
      return
    }
    const body: Parameters<typeof UsersService.updateUser>[0]["body"] = {
      role,
      is_active: active,
    }
    if (isSuperAdmin) {
      body.can_scan = role === "class_representative" ? false : scan
      body.is_superuser = role === "super_admin"
    }
    mutation.mutate({ id: user.id, body })
  }

  const meta: AccountsMeta = {
    currentUserId: currentUser?.id,
    isSuperAdmin,
    saving: mutation.isPending,
    access,
    change,
    save,
    edit: (user) => setEditing({ id: user.id, role: user.role ?? "student" }),
  }
  const edited = users.find((user) => user.id === editing?.id)

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
          User Accounts
        </h1>
        <div className="flex flex-wrap gap-2">
          {tab === "class-representatives" ? (
            <ClassRepresentativesActions />
          ) : (
            <>
              {isSuperAdmin && (
                <>
                  <ImportAccounts />
                  <ManagePositions />
                </>
              )}
              <AddAccount isSuperAdmin={isSuperAdmin} />
            </>
          )}
        </div>
      </div>
      <div>
        {isSuperAdmin ? (
          <TabBand
            label="Accounts page views"
            tabs={TABS}
            value={tab}
            onChange={changeTab}
          />
        ) : null}
        {tab === "class-representatives" ? (
          <ClassRepresentativesPanel />
        ) : (
          <>
            {query.isError && (
              <Card className="mb-4">
                <CardContent className="py-8 text-center text-sm text-destructive">
                  Unable to load users.
                </CardContent>
              </Card>
            )}
            <DataTable
              columns={columns}
              data={users}
              meta={meta}
              getRowKey={(user) => user.id}
              filters={
                <div className="grid min-w-0 gap-3">
                  <FilterSearch
                    ariaLabel="Search by name, email, student ID, or position"
                    value={q}
                    onChange={setQ}
                    placeholder="Search by name, email, or position"
                  />
                  {q ? (
                    <div className="flex justify-end">
                      <ResetFiltersButton onClick={() => setQ("")} />
                    </div>
                  ) : null}
                </div>
              }
              emptyTitle={
                query.isLoading ? "Loading users..." : "No users found."
              }
              selection={{
                getRowId: (user) => user.id,
                getRowLabel: (user) => user.full_name || user.email,
                csvName: "user-accounts",
                csvRows: (rows) => [
                  ["Name", "Email", "Role", "Position", "Status"],
                  ...rows.map((user) => [
                    user.full_name ?? "",
                    user.email,
                    roleLabel(user.role ?? "student"),
                    positionName(user.position_id),
                    user.is_active ? "Active" : "Inactive",
                  ]),
                ],
              }}
            />
          </>
        )}
      </div>
      {editing && edited && (
        <EditAccount
          user={edited}
          positions={positions}
          isSuperAdmin={isSuperAdmin}
          active={access(edited).active}
          scan={access(edited).scan}
          initialRole={editing.role}
          editableRoles={editableRoles(edited, isSuperAdmin)}
          onClose={() => setEditing(null)}
          onDismiss={() => {
            setEditing(null)
            change(edited.id, { role: edited.role ?? "student" })
          }}
          onSaved={() => {
            clearDraft(edited.id)
            refresh()
          }}
        />
      )}
    </div>
  )
}
