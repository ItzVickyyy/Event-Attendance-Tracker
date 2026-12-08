import { Info, LogOut, Settings2, UserRound } from "lucide-react"
import { useState } from "react"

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
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import useAuth from "@/hooks/useAuth"

/** The profile button at the right end of the top bar. */
export function User() {
  const { user, logout } = useAuth()
  const [aboutOpen, setAboutOpen] = useState(false)
  const [logoutOpen, setLogoutOpen] = useState(false)

  if (!user) return null

  const name = user.full_name || user.email

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            variant="outline"
            data-testid="user-menu"
            className="h-auto min-h-11 w-auto max-w-[280px] min-w-0 justify-start gap-2 rounded-lg border-border bg-card px-1.5 py-1.5 text-left shadow-xs hover:bg-muted dark:border-input dark:bg-input/30 dark:hover:bg-input/50 sm:px-2"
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
