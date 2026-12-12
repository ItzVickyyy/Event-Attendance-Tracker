import { createFileRoute } from "@tanstack/react-router"
import { useState } from "react"

import { TabBand } from "@/components/Common/TabBand"
import ChangePassword from "@/components/UserSettings/ChangePassword"
import DeleteAccount from "@/components/UserSettings/DeleteAccount"
import UserInformation from "@/components/UserSettings/UserInformation"
import useAuth from "@/hooks/useAuth"

const tabsConfig = [
  { id: "my-profile", label: "My profile", component: UserInformation },
  { id: "password", label: "Password", component: ChangePassword },
  { id: "danger-zone", label: "Danger zone", component: DeleteAccount },
]

export const Route = createFileRoute("/_layout/settings")({
  component: UserSettings,
  head: () => ({
    meta: [
      {
        title: "Settings - Event Attendance Tracker",
      },
    ],
  }),
})

function UserSettings() {
  const { user: currentUser } = useAuth()
  const [tab, setTab] = useState("my-profile")
  const finalTabs = currentUser?.is_superuser
    ? tabsConfig.slice(0, 3)
    : tabsConfig

  if (!currentUser) {
    return null
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
          User Settings
        </h1>
      </div>

      <div>
        <TabBand
          label="Settings sections"
          tabs={finalTabs}
          value={tab}
          onChange={setTab}
        />
        <div className="rounded-xl border bg-card p-4 shadow-sm sm:p-5">
          {finalTabs.map((item) =>
            item.id === tab ? <item.component key={item.id} /> : null,
          )}
        </div>
      </div>
    </div>
  )
}
