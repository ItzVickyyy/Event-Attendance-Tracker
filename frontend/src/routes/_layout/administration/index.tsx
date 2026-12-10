import { createFileRoute, redirect } from "@tanstack/react-router"

// The Administration overview page is gone: Administration opens on Officers.
export const Route = createFileRoute("/_layout/administration/")({
  beforeLoad: () => {
    throw redirect({ to: "/administration/officers" })
  },
})
