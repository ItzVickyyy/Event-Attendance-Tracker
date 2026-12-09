import * as DropdownMenuPrimitive from "@radix-ui/react-dropdown-menu"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { CalendarDays, Check } from "lucide-react"
import { toast } from "sonner"

import { HeaderBubble } from "@/components/Layout/HeaderBubble"
import { HEADER_BUTTON_CLASS } from "@/components/Layout/NotificationBell"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { useAcademicYear } from "@/context/AcademicYearContext"
import useAuth from "@/hooks/useAuth"

/** The academic year the pages show: a calendar button in the top bar. */
export function AcademicYearMenu() {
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

  if (!user) return null
  const canSeeAcademicYear =
    user.role !== "class_representative" &&
    (!user.is_developer ||
      user.is_superuser ||
      user.role === "admin" ||
      user.role === "super_admin")
  if (!canSeeAcademicYear) return null

  const label = activeAcademicYear
    ? `Academic Year: ${activeAcademicYear.label}`
    : "Academic Year"

  return (
    <div className="relative">
      {/* Stays on screen from sm: it says which academic year the pages are showing. Hidden on phones. */}
      <HeaderBubble
        text={activeAcademicYear ? `A.Y. ${activeAcademicYear.label}` : ""}
        visible={Boolean(activeAcademicYear)}
        testId="academic-year-bubble"
        placement="left"
        phoneTop="top-[4.25rem]"
        hideOnPhone
      />
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            variant="outline"
            size="icon"
            data-testid="top-nav-academic-year"
            className={`${HEADER_BUTTON_CLASS} icon-grow`}
            aria-label={label}
            title={label}
            disabled={isLoading || academicYears.length === 0}
          >
            <CalendarDays className="size-4" aria-hidden="true" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="end"
          sideOffset={8}
          collisionPadding={8}
          className="w-[min(15rem,calc(100vw-1.5rem))] overflow-hidden p-0"
        >
          <div className="border-b border-t-2 border-t-brand px-3 py-2.5">
            <DropdownMenuLabel className="p-0 text-sm font-semibold">
              Academic Year Session
            </DropdownMenuLabel>
          </div>
          <DropdownMenuPrimitive.RadioGroup
            value={activeAcademicYear?.id ?? ""}
            onValueChange={setActiveAcademicYearId}
            className="flex max-h-72 flex-col gap-0.5 overflow-y-auto p-1.5"
          >
            {academicYears.map((year) => (
              <DropdownMenuPrimitive.RadioItem
                key={year.id}
                value={year.id}
                onSelect={(event) => event.preventDefault()}
                className="group flex cursor-default items-center gap-3 rounded-md border border-transparent px-2.5 py-1.5 text-sm outline-hidden select-none focus:bg-muted data-[state=checked]:border-brand/30 data-[state=checked]:bg-brand/5 data-[state=checked]:focus:bg-brand/10"
              >
                <span className="flex min-w-0 flex-1 items-center gap-2">
                  <span className="font-semibold tabular-nums group-data-[state=checked]:text-brand">
                    {year.label}
                  </span>
                  {year.id === currentAcademicYear?.id ? (
                    <span className="rounded-sm bg-muted px-1.5 py-0.5 text-[11px] font-medium leading-none text-muted-foreground">
                      Default
                    </span>
                  ) : null}
                </span>
                <span
                  aria-hidden="true"
                  className="flex size-4.5 shrink-0 items-center justify-center rounded-full border border-border text-transparent group-data-[state=checked]:border-brand group-data-[state=checked]:bg-brand group-data-[state=checked]:text-background"
                >
                  <Check className="size-2.5" strokeWidth={3} />
                </span>
              </DropdownMenuPrimitive.RadioItem>
            ))}
          </DropdownMenuPrimitive.RadioGroup>
          {user.role === "super_admin" &&
          activeAcademicYear &&
          activeAcademicYear.id !== currentAcademicYear?.id ? (
            <div className="border-t p-1.5">
              <DropdownMenuItem
                disabled={setDefault.isPending}
                className="justify-center gap-2 py-1.5 font-medium"
                onSelect={(event) => {
                  event.preventDefault()
                  setDefault.mutate()
                }}
              >
                <Check className="size-4" />
                Make {activeAcademicYear.label} default
              </DropdownMenuItem>
            </div>
          ) : null}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
}
