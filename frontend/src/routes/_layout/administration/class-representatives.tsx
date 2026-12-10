import { createFileRoute, redirect } from "@tanstack/react-router"

// Class Representatives is now a tab of the Accounts page.
export const Route = createFileRoute(
  "/_layout/administration/class-representatives",
)({
  beforeLoad: () => {
    try {
      sessionStorage.setItem("accounts-page-tab", "class-representatives")
    } catch {
      // Storage may be unavailable; Accounts opens on its first tab.
    }
    throw redirect({ to: "/administration/users" })
  },
})
