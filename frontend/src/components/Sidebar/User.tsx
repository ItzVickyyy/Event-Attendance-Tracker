import { useMutation, useQueryClient } from "@tanstack/react-query"
import {
  CalendarDays,
  Check,
  Info,
  LogOut,
  Settings2,
  UserRound,
} from "lucide-react"
import { useState } from "react"
import { toast } from "sonner"

import { AboutDialog } from "@/components/Common/InfoDialogs"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { useAcademicYear } from "@/context/AcademicYearContext"
import useAuth from "@/hooks/useAuth"

/** The academic year the pages show, as a submenu of the profile menu. */
function AcademicYearMenu() {
  const {
    academicYears,
    activeAcademicYear,
    currentAcademicYear,
    setActiveAcademicYearId,
    isLoading,
  } = useAcademicYear()
  const { user } = useAuth()
  const queryClient = useQueryClient()
  const setDefault = useMutation({
    mutationFn: async () => {
      if (!activeAcademicYear) throw new Error("Select an academic year first")
      const token = localStorage.getItem("access_token")
      const response = await fetch(
        `${import.meta.env.VITE_API_URL ?? ""}/api/v1/academic-registry/academic-years/${activeAcademicYear.id}/set-current`,
        {
          method: "POST",
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        },
      )
      if (!response.ok) {
        const body = await response.json().catch(() => null)
        throw new Error(
          body?.detail ?? "Unable to change the default academic year",
        )
      }
      return response.json()
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: ["academicYears", "global"],
      })
      void queryClient.invalidateQueries({
        queryKey: ["academicYears", "section-registry"],
      })
    },
    onError: (error) => toast.error(error.message),
  })
  const label = activeAcademicYear
    ? `Academic Year: ${activeAcademicYear.label}`
    : "Academic Year"

  return (
    <DropdownMenuSub>
      <DropdownMenuSubTrigger
        className="gap-2"
        disabled={isLoading || academicYears.length === 0}
      >
        <CalendarDays className="size-4 text-muted-foreground" />
        {label}
      </DropdownMenuSubTrigger>
      <DropdownMenuSubContent className="w-56">
        <DropdownMenuRadioGroup
          value={activeAcademicYear?.id ?? ""}
          onValueChange={setActiveAcademicYearId}
        >
          {academicYears.map((year) => (
            <DropdownMenuRadioItem
              key={year.id}
              value={year.id}
              onSelect={(event) => event.preventDefault()}
            >
              {year.label}
              {year.id === currentAcademicYear?.id && (
                <span className="ml-auto text-xs text-muted-foreground">
                  Default
                </span>
              )}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
        {user?.role === "super_admin" &&
          activeAcademicYear &&
          activeAcademicYear.id !== currentAcademicYear?.id && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                disabled={setDefault.isPending}
                onSelect={(event) => {
                  event.preventDefault()
                  setDefault.mutate()
                }}
              >
                <Check className="size-4" />
                Make {activeAcademicYear.label} default
              </DropdownMenuItem>
            </>
          )}
      </DropdownMenuSubContent>
    </DropdownMenuSub>
  )
}

/** The profile button at the right end of the top bar. */
export function User() {
  const { user, logout } = useAuth()
  const [aboutOpen, setAboutOpen] = useState(false)
  const [logoutOpen, setLogoutOpen] = useState(false)

  if (!user) return null

  const name = user.full_name || user.email
  const showAcademicYear =
    user.role !== "class_representative" &&
    (!user.is_developer ||
      user.is_superuser ||
      user.role === "admin" ||
      user.role === "super_admin")

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            variant="outline"
            data-testid="user-menu"
            className="h-auto min-h-11 w-auto max-w-[280px] min-w-0 justify-start gap-2 rounded-lg border-border bg-card px-1.5 py-1.5 text-left shadow-xs hover:bg-muted sm:px-2"
            aria-label="Open profile menu"
            title={name}
          >
            <span className="flex size-8 shrink-0 items-center justify-center rounded-full border border-brand/20 bg-brand/10 text-brand">
              <UserRound className="size-4" />
            </span>
            <span className="hidden min-w-0 flex-1 md:block">
              <span className="block truncate text-sm font-medium">{name}</span>
              {user.full_name ? (
                <span className="block truncate text-xs font-normal text-muted-foreground">
                  {user.email}
                </span>
              ) : null}
            </span>
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent className="w-72" align="end" sideOffset={8}>
          <DropdownMenuLabel className="md:hidden">
            <span className="block truncate text-sm font-medium">{name}</span>
            <span className="block truncate text-xs font-normal text-muted-foreground">
              {user.email}
            </span>
          </DropdownMenuLabel>
          <DropdownMenuSeparator className="md:hidden" />
          <DropdownMenuItem
            onSelect={() =>
              window.dispatchEvent(new Event("open-account-modal"))
            }
          >
            <UserRound className="size-4" />
            My Account
          </DropdownMenuItem>
          <DropdownMenuItem
            onSelect={() =>
              window.dispatchEvent(new Event("open-settings-modal"))
            }
          >
            <Settings2 className="size-4" />
            Settings
          </DropdownMenuItem>
          {showAcademicYear ? <AcademicYearMenu /> : null}
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={() => setAboutOpen(true)}>
            <Info className="size-4" />
            Learn more
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            variant="destructive"
            data-testid="logout-menu"
            onSelect={() => setLogoutOpen(true)}
          >
            <LogOut className="size-4" />
            Log out
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <AboutDialog open={aboutOpen} onOpenChange={setAboutOpen} />
      <Dialog open={logoutOpen} onOpenChange={setLogoutOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Log out?</DialogTitle>
            <DialogDescription>
              You will need your email address and password to sign in again.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setLogoutOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              data-testid="logout-confirm"
              onClick={() => {
                setLogoutOpen(false)
                logout()
              }}
            >
              Log out
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
