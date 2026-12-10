import { createFileRoute, Outlet, redirect } from "@tanstack/react-router"

import { UsersService } from "@/client"

// Administration (Officers, User Accounts, Management Reports, Backup and
// Restore) is for Super Admins only. Audit Logs also stays open to the
// separate Developer capability; that page checks its own access.
export const Route = createFileRoute("/_layout/administration")({
  beforeLoad: async ({ location }) => {
    const { data: user } = await UsersService.readUserMe()
    const isSuperAdmin = Boolean(
      user.is_superuser || user.role === "super_admin",
    )
    const isAuditLogs = location.pathname.startsWith(
      "/administration/audit-logs",
    )
    if (isSuperAdmin || (isAuditLogs && user.is_developer)) return
    throw redirect({ to: user.is_developer ? "/developer" : "/dashboard" })
  },
  component: AdministrationLayout,
})

function AdministrationLayout() {
  return <Outlet />
}
