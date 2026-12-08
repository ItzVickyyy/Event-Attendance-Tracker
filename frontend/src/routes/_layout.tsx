import { useQueryClient } from "@tanstack/react-query"
import {
  createFileRoute,
  Outlet,
  redirect,
  useRouterState,
} from "@tanstack/react-router"
import { Eye, EyeOff, KeyRound, ShieldAlert } from "lucide-react"
import { useEffect, useState } from "react"
import { toast } from "sonner"
import { UsersService } from "@/client"
import { AccountModal } from "@/components/Account/AccountModal"
import { AppBackdrop } from "@/components/Common/AppBackdrop"
import { Footer } from "@/components/Common/Footer"
import { AppHeader } from "@/components/Layout/AppHeader"
import AppSidebar from "@/components/Sidebar/AppSidebar"
import {
  AppearancePreferencesInitializer,
  AppearanceSettings,
} from "@/components/UserSettings/AppearanceSettings"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar"
import { AcademicYearProvider } from "@/context/AcademicYearContext"
import useAuth, { isLoggedIn } from "@/hooks/useAuth"

export const Route = createFileRoute("/_layout")({
  component: Layout,
  beforeLoad: async ({ location }) => {
    if (!isLoggedIn()) throw redirect({ to: "/login" })

    const user = await UsersService.readUserMe()
      .then((response) => response.data)
      .catch((error: unknown) => {
        const status =
          error && typeof error === "object" && "status" in error
            ? error.status
            : undefined
        if (status === 401) {
          localStorage.removeItem("access_token")
          throw redirect({ to: "/login" })
        }
        throw error
      })

    const path = location.pathname
    const isSuperAdmin = Boolean(
      user.is_superuser || user.role === "super_admin",
    )
    const isAdmin = isSuperAdmin || user.role === "admin"
    const isDeveloper = Boolean(user.is_developer)

    if (
      path.startsWith("/administration") &&
      !isAdmin &&
      !(path.startsWith("/administration/audit-logs") && isDeveloper)
    ) {
      throw redirect({ to: "/dashboard" })
    }

    const superAdminOnlyPath =
      path.startsWith("/administration/class-representatives") ||
      path.startsWith("/administration/scanner-permissions") ||
      path.startsWith("/settings")

    if (superAdminOnlyPath && !isSuperAdmin) {
      throw redirect({ to: "/dashboard" })
    }

    if (
      path.startsWith("/administration/audit-logs") &&
      !isSuperAdmin &&
      !isDeveloper
    ) {
      throw redirect({ to: "/dashboard" })
    }

    const isIsolatedDeveloper = isDeveloper && !isAdmin
    const allowedDeveloperPath =
      path.startsWith("/developer") ||
      path.startsWith("/account") ||
      path.startsWith("/activity-log") ||
      path.startsWith("/administration/audit-logs")

    if (isIsolatedDeveloper && !allowedDeveloperPath) {
      throw redirect({ to: "/developer" })
    }
  },
})

function Layout() {
  const { user } = useAuth()
  const pathname = useRouterState({
    select: (state) => (state.resolvedLocation ?? state.location).pathname,
  })
  const queryClient = useQueryClient()
  const mustChangePassword = Boolean((user as any)?.must_change_password)
  const [accountModalOpen, setAccountModalOpen] = useState(false)
  const [settingsModalOpen, setSettingsModalOpen] = useState(false)

  const [passwordModalOpen, setPasswordModalOpen] = useState(mustChangePassword)
  const [currentPassword, setCurrentPassword] = useState("")
  const [newPassword, setNewPassword] = useState("")
  const [confirmPassword, setConfirmPassword] = useState("")
  const [changingPassword, setChangingPassword] = useState(false)
  const [showCurrentPassword, setShowCurrentPassword] = useState(false)
  const [showNewPassword, setShowNewPassword] = useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)

  useEffect(() => {
    if (mustChangePassword) setPasswordModalOpen(true)
  }, [mustChangePassword])

  useEffect(() => {
    const openAccount = () => setAccountModalOpen(true)
    const openSettings = () => setSettingsModalOpen(true)
    window.addEventListener("open-account-modal", openAccount)
    window.addEventListener("open-settings-modal", openSettings)
    return () => {
      window.removeEventListener("open-account-modal", openAccount)
      window.removeEventListener("open-settings-modal", openSettings)
    }
  }, [])

  const updateInitialPassword = async () => {
    if (!currentPassword || !newPassword || !confirmPassword) {
      toast.error("Please complete all password fields")
      return
    }
    if (newPassword !== confirmPassword) {
      toast.error("New passwords do not match")
      return
    }
    if (currentPassword === newPassword) {
      toast.error("New password must be different from the temporary password")
      return
    }
    setChangingPassword(true)
    try {
      const response = await fetch("/api/v1/users/me/password", {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${localStorage.getItem("access_token")}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          current_password: currentPassword,
          new_password: newPassword,
        }),
      })
      const body = await response.json().catch(() => null)
      if (!response.ok) {
        toast.error(body?.detail ?? "Unable to change password")
        return
      }
      setPasswordModalOpen(false)
      setCurrentPassword("")
      setNewPassword("")
      setConfirmPassword("")
      toast.success("Password updated successfully")
      await queryClient.invalidateQueries({ queryKey: ["currentUser"] })
    } finally {
      setChangingPassword(false)
    }
  }

  return (
    <AcademicYearProvider>
      <SidebarProvider>
        <AppSidebar />
        <SidebarInset className="min-w-0">
          <AppHeader />
          <main className="relative min-w-0 flex-1 px-3 py-4 sm:px-6 sm:py-6 lg:px-8">
            <AppBackdrop />
            {/* Keyed by path so each page gets the same soft entrance. */}
            <div
              key={pathname}
              className="page-enter relative mx-auto w-full max-w-7xl min-w-0"
            >
              <Outlet />
            </div>
          </main>
          <Dialog
            open={passwordModalOpen}
            onOpenChange={(open) => {
              if (!mustChangePassword) setPasswordModalOpen(open)
            }}
          >
            <DialogContent
              showCloseButton={!mustChangePassword}
              onEscapeKeyDown={(event) => {
                if (mustChangePassword) event.preventDefault()
              }}
              onPointerDownOutside={(event) => {
                if (mustChangePassword) event.preventDefault()
              }}
            >
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2">
                  <KeyRound className="size-5" />
                  Update Your Password
                </DialogTitle>
                <DialogDescription>
                  Your account was created with a temporary password. Please
                  update it before continuing to use your account.
                </DialogDescription>
              </DialogHeader>

              <Alert>
                <ShieldAlert className="size-4" />
                <AlertTitle>Action required</AlertTitle>
                <AlertDescription>
                  You are already on your Dashboard. You can review the page
                  behind this notice, but your new password must be saved before
                  you continue using the system.
                </AlertDescription>
              </Alert>

              <div className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="initial-current-password">
                    Temporary password
                  </Label>
                  <div className="relative">
                    <Input
                      id="initial-current-password"
                      type={showCurrentPassword ? "text" : "password"}
                      value={currentPassword}
                      onChange={(event) =>
                        setCurrentPassword(event.target.value)
                      }
                      autoComplete="current-password"
                      placeholder="Enter your temporary password"
                      className="pr-10"
                    />
                    <button
                      type="button"
                      className="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-muted-foreground hover:text-foreground"
                      onClick={() =>
                        setShowCurrentPassword(!showCurrentPassword)
                      }
                      aria-label={
                        showCurrentPassword
                          ? "Hide temporary password"
                          : "Show temporary password"
                      }
                      title={
                        showCurrentPassword ? "Hide password" : "Show password"
                      }
                    >
                      {showCurrentPassword ? (
                        <EyeOff className="size-4" />
                      ) : (
                        <Eye className="size-4" />
                      )}
                    </button>
                  </div>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="initial-new-password">New password</Label>
                  <div className="relative">
                    <Input
                      id="initial-new-password"
                      type={showNewPassword ? "text" : "password"}
                      value={newPassword}
                      onChange={(event) => setNewPassword(event.target.value)}
                      autoComplete="new-password"
                      placeholder="Create a new password"
                      className="pr-10"
                    />
                    <button
                      type="button"
                      className="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-muted-foreground hover:text-foreground"
                      onClick={() => setShowNewPassword(!showNewPassword)}
                      aria-label={
                        showNewPassword
                          ? "Hide new password"
                          : "Show new password"
                      }
                      title={
                        showNewPassword ? "Hide password" : "Show password"
                      }
                    >
                      {showNewPassword ? (
                        <EyeOff className="size-4" />
                      ) : (
                        <Eye className="size-4" />
                      )}
                    </button>
                  </div>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="initial-confirm-password">
                    Confirm new password
                  </Label>
                  <div className="relative">
                    <Input
                      id="initial-confirm-password"
                      type={showConfirmPassword ? "text" : "password"}
                      value={confirmPassword}
                      onChange={(event) =>
                        setConfirmPassword(event.target.value)
                      }
                      autoComplete="new-password"
                      placeholder="Re-enter your new password"
                      className="pr-10"
                    />
                    <button
                      type="button"
                      className="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-muted-foreground hover:text-foreground"
                      onClick={() =>
                        setShowConfirmPassword(!showConfirmPassword)
                      }
                      aria-label={
                        showConfirmPassword
                          ? "Hide confirm new password"
                          : "Show confirm new password"
                      }
                      title={
                        showConfirmPassword ? "Hide password" : "Show password"
                      }
                    >
                      {showConfirmPassword ? (
                        <EyeOff className="size-4" />
                      ) : (
                        <Eye className="size-4" />
                      )}
                    </button>
                  </div>
                </div>{" "}
              </div>

              <DialogFooter>
                <Button
                  type="button"
                  onClick={() => void updateInitialPassword()}
                  disabled={changingPassword}
                >
                  {changingPassword ? "Updating..." : "Update Password"}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
          <AppearancePreferencesInitializer />
          <Dialog open={accountModalOpen} onOpenChange={setAccountModalOpen}>
            <DialogContent className="max-h-[85dvh] overflow-y-auto sm:max-w-3xl">
              <AccountModal />
            </DialogContent>
          </Dialog>
          <Dialog open={settingsModalOpen} onOpenChange={setSettingsModalOpen}>
            <DialogContent className="h-[85dvh] max-h-[850px] overflow-hidden p-0 sm:max-w-4xl">
              <div className="flex h-full min-h-0 flex-col">
                <DialogHeader className="shrink-0 border-b px-6 py-4">
                  <DialogTitle>Settings</DialogTitle>
                  <DialogDescription>
                    Personalize your appearance and accessibility preferences.
                  </DialogDescription>
                </DialogHeader>
                <div className="min-h-0 flex-1">
                  <AppearanceSettings />
                </div>
              </div>
            </DialogContent>
          </Dialog>
          <Footer />
        </SidebarInset>
      </SidebarProvider>
    </AcademicYearProvider>
  )
}
