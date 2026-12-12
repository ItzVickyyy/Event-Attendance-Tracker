import { UserPlus, UsersRound } from "lucide-react"
import { useState } from "react"
import { Button } from "@/components/ui/button"
import { getYearNumber, useEventRegistration } from "./useEventRegistration"

const YEARS = [
  { value: 1, label: "1st Year" },
  { value: 2, label: "2nd Year" },
  { value: 3, label: "3rd Year" },
  { value: 4, label: "4th Year" },
]

// Choose the eligible sections (saved on their own) and register their
// students, on the event page. The logic is the Registration page's.
export function EventRegistrationCard({
  eventId,
  bare = false,
}: {
  eventId: string
  /** Inside a pop-up: no card frame and no title. */
  bare?: boolean
}) {
  const {
    selectedSections,
    sectionsQuery,
    registrationQuery,
    registered,
    studentQueries,
    saveSectionsMutation,
    mutation,
    enrolledBySection,
    registrySectionNames,
    orderedSections,
    toggleSectionGroup,
    eligibleCount,
    missing,
  } = useEventRegistration(eventId)
  // 0 = every year. This only filters what is listed; it selects nothing.
  const [year, setYear] = useState(0)
  const shown = orderedSections.filter(
    (section) => year === 0 || getYearNumber(section.year_level) === year,
  )
  const allShownSelected =
    shown.length > 0 &&
    shown.every((section) => selectedSections.includes(section.id))
  const countsFailed = registrationQuery.isError || studentQueries.isError

  return (
    <section
      aria-label="Registration"
      className={
        bare
          ? "flex min-w-0 flex-col gap-4"
          : "flex min-w-0 flex-col gap-4 rounded-xl border bg-card p-4 shadow-sm sm:p-5"
      }
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        {bare ? null : (
          <h2 className="flex items-center gap-2.5 text-lg font-semibold tracking-tight">
            <UsersRound className="size-6 text-brand" aria-hidden="true" />
            Registration
          </h2>
        )}
        <div className="flex flex-wrap items-center gap-3 sm:ml-auto sm:justify-end">
          <p className="text-sm font-medium">
            {countsFailed ? "—" : registered.length} registered •{" "}
            {countsFailed ? "—" : missing} eligible not registered
          </p>
          <Button
            disabled={
              selectedSections.length === 0 ||
              eligibleCount === 0 ||
              missing === 0 ||
              mutation.isPending ||
              sectionsQuery.isLoading ||
              sectionsQuery.isError ||
              registrationQuery.isLoading ||
              registrationQuery.isError ||
              studentQueries.isLoading ||
              studentQueries.isError
            }
            onClick={() => mutation.mutate()}
          >
            <UserPlus />
            {mutation.isPending ? "Registering…" : "Register All Eligible"}
          </Button>
        </div>
      </div>

      <p className="text-sm text-muted-foreground">
        Everyone is included. Select sections only to limit this event to them.
        Changes save automatically.
      </p>

      {sectionsQuery.isLoading ? (
        <p className="text-sm text-muted-foreground">Loading sections…</p>
      ) : sectionsQuery.isError ? (
        <div className="space-y-2" role="alert">
          <p className="text-sm text-destructive">
            Unable to load eligible sections. Your current selections have not
            been changed.
          </p>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => sectionsQuery.refetch()}
          >
            Retry loading sections
          </Button>
        </div>
      ) : orderedSections.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          No sections are available. Check the academic year and section setup.
        </p>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant={year === 0 ? "default" : "outline"}
              aria-pressed={year === 0}
              onClick={() => setYear(0)}
            >
              All
            </Button>
            {YEARS.map((item) => (
              <Button
                key={item.value}
                type="button"
                size="sm"
                variant={year === item.value ? "default" : "outline"}
                aria-pressed={year === item.value}
                disabled={
                  !orderedSections.some(
                    (section) =>
                      getYearNumber(section.year_level) === item.value,
                  )
                }
                onClick={() => setYear(item.value)}
              >
                {item.label}
              </Button>
            ))}
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="ml-auto"
              disabled={shown.length === 0}
              onClick={() => toggleSectionGroup(shown.map((s) => s.id))}
            >
              {allShownSelected ? "Clear shown" : "Select shown"}
            </Button>
          </div>

          <div className="grid grid-cols-1 gap-2 min-[28rem]:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-5">
            {shown.map((section) => {
              const checked = selectedSections.includes(section.id)
              const enrolled = enrolledBySection.get(section.id)
              return (
                <label
                  key={section.id}
                  className={`flex min-h-14 cursor-pointer items-center justify-between gap-2 rounded-lg border p-3 transition-colors hover:bg-muted/50 ${checked ? "border-primary bg-primary/5" : enrolled === 0 ? "bg-muted/40 text-muted-foreground" : "bg-background"}`}
                >
                  <span className="min-w-0">
                    <span className="block break-words font-medium">
                      {registrySectionNames.get(section.id) ??
                        section.section_name}
                    </span>
                    <span className="text-sm text-muted-foreground">
                      {enrolled === undefined
                        ? ""
                        : enrolled === 0
                          ? "No students yet"
                          : `${enrolled} ${enrolled === 1 ? "student" : "students"}`}
                    </span>
                  </span>
                  <input
                    type="checkbox"
                    className="size-5 shrink-0 accent-primary"
                    checked={checked}
                    aria-label={`Eligible: ${registrySectionNames.get(section.id) ?? section.section_name}`}
                    onChange={() => toggleSectionGroup([section.id])}
                  />
                </label>
              )
            })}
          </div>
        </>
      )}

      {saveSectionsMutation.isPending && (
        <p role="status" className="text-sm text-muted-foreground">
          Saving eligible sections…
        </p>
      )}
      {saveSectionsMutation.isSuccess && !saveSectionsMutation.isPending && (
        <p role="status" className="text-sm text-muted-foreground">
          Saved. The list of students is updated.
        </p>
      )}
      {saveSectionsMutation.isError && (
        <div className="space-y-2" role="alert">
          <p className="text-sm text-destructive">
            Could not save eligible sections.
          </p>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => saveSectionsMutation.mutate(selectedSections)}
          >
            Retry saving sections
          </Button>
        </div>
      )}
      {registrationQuery.isError && (
        <div className="space-y-2" role="alert">
          <p className="text-sm text-destructive">
            Unable to load current registrations. The counts may be incomplete.
          </p>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => registrationQuery.refetch()}
          >
            Retry loading registrations
          </Button>
        </div>
      )}
      {selectedSections.length > 0 && studentQueries.isError && (
        <div className="space-y-2" role="alert">
          <p className="text-sm text-destructive">
            Unable to load students for the selected sections.
          </p>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => studentQueries.refetch()}
          >
            Retry loading students
          </Button>
        </div>
      )}
      {mutation.isSuccess && (
        <p className="text-sm text-muted-foreground">
          Registration population updated.
        </p>
      )}
      {mutation.isError && (
        <p className="text-sm text-destructive">
          Some registrations could not be created. Refresh and retry.
        </p>
      )}
    </section>
  )
}
