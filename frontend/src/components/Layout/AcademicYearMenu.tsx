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
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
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
      {/* Stays on screen: it says which academic year the pages are showing. */}
      <HeaderBubble
        text={activeAcademicYear ? `A.Y. ${activeAcademicYear.label}` : ""}
        visible={Boolean(activeAcademicYear)}
        testId="academic-year-bubble"
        placement="left"
        phoneTop="top-[4.25rem]"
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
          className="w-56"
        >
          <DropdownMenuLabel>Academic Year</DropdownMenuLabel>
          <DropdownMenuSeparator />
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
          {user.role === "super_admin" &&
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
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
}
