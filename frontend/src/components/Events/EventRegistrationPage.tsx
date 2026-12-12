import { Link } from "@tanstack/react-router"
import { ArrowLeft, Check, Users } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  getYearNumber,
  useEventRegistration,
  yearLabel,
} from "./useEventRegistration"

export function EventRegistrationPage({ eventId }: { eventId: string }) {
  const {
    selectedSections,
    setSelectedSections,
    eventQuery,
    event,
    sectionsQuery,
    registrationQuery,
    registered,
    studentQueries,
    saveSectionsMutation,
    mutation,
    sections,
    enrolledBySection,
    registrySectionNames,
    orderedSections,
    allSectionsSelected,
    toggleSectionGroup,
    eligibleCount,
    missing,
  } = useEventRegistration(eventId)
  // Next to the section list, so choosing and registering happen in one place.
  const registerAction = (
    <div className="space-y-3 border-t pt-4">
      <div className="flex flex-wrap gap-2">
        <Button
          disabled={
            selectedSections.length === 0 ||
            eligibleCount === 0 ||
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
          <Check />
          {mutation.isPending ? "Registering…" : "Register selected sections"}
        </Button>
      </div>
      {saveSectionsMutation.isPending && (
        <p role="status" className="text-sm text-muted-foreground">
          Saving eligible sections…
        </p>
      )}
      {saveSectionsMutation.isSuccess && !saveSectionsMutation.isPending && (
        <p role="status" className="text-sm text-muted-foreground">
          Sections saved. Press "Register selected sections" to add their
          students.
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
    </div>
  )
  if (eventQuery.isLoading)
    return (
      <Card>
        <CardContent className="py-12 text-center text-sm text-muted-foreground">
          Loading event…
        </CardContent>
      </Card>
    )
  if (eventQuery.isError)
    return (
      <Card>
        <CardContent className="space-y-3 py-12 text-center">
          <div role="alert">
            <p className="font-medium text-destructive">
              Unable to load event details.
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              Check your connection and try again.
            </p>
          </div>
          <div className="flex justify-center gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => eventQuery.refetch()}
            >
              Retry loading event
            </Button>
            <Button variant="ghost" asChild>
              <Link to="/events">
                <ArrowLeft />
                Back to events
              </Link>
            </Button>
          </div>
        </CardContent>
      </Card>
    )
  if (!event)
    return (
      <Card>
        <CardContent className="py-12 text-center">
          <p className="font-medium">Event not found.</p>
          <Button className="mt-4" variant="outline" asChild>
            <Link to="/events">
              <ArrowLeft />
              Back to events
            </Link>
          </Button>
        </CardContent>
      </Card>
    )
  return (
    <div className="space-y-6">
      <header>
        <Button variant="ghost" size="sm" asChild>
          <Link to="/events/$eventId" params={{ eventId }}>
            <ArrowLeft />
            Event Details
          </Link>
        </Button>
        <p className="mt-4 text-sm text-muted-foreground">Registration</p>
        <h1 className="text-2xl font-semibold tracking-tight">
          {event.event_name}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Select sections to define the expected student population.
        </p>
      </header>
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Eligible Sections</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {sectionsQuery.isLoading ? (
            <p className="text-sm text-muted-foreground">Loading sections…</p>
          ) : sectionsQuery.isError ? (
            <div className="space-y-2" role="alert">
              <p className="text-sm text-destructive">
                Unable to load eligible sections. Your current selections have
                not been changed.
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
          ) : sections.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No sections are available. Check the academic year and section
              setup.
            </p>
          ) : (
            <>
              <div className="rounded-lg border bg-muted/20 p-3 sm:p-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="font-medium">
                      {selectedSections.length} of {sections.length} sections
                      selected
                    </p>
                    <p className="text-sm text-muted-foreground">
                      Choose sections individually or use the year shortcuts.
                    </p>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="w-full sm:w-auto"
                    onClick={() =>
                      setSelectedSections(
                        allSectionsSelected
                          ? []
                          : sections.map((section) => section.id),
                      )
                    }
                  >
                    {allSectionsSelected
                      ? "Clear selection"
                      : "Select all sections"}
                  </Button>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                {[1, 2, 3, 4].map((year) => {
                  const yearSections = sections.filter(
                    (section) => getYearNumber(section.year_level) === year,
                  )
                  const allYearSelected =
                    yearSections.length > 0 &&
                    yearSections.every((section) =>
                      selectedSections.includes(section.id),
                    )
                  return (
                    <Button
                      key={year}
                      type="button"
                      size="sm"
                      variant={allYearSelected ? "default" : "outline"}
                      disabled={yearSections.length === 0}
                      onClick={() =>
                        toggleSectionGroup(
                          yearSections.map((section) => section.id),
                        )
                      }
                    >
                      {allYearSelected ? "Clear" : "Select"}{" "}
                      {year === 1
                        ? "1st"
                        : year === 2
                          ? "2nd"
                          : year === 3
                            ? "3rd"
                            : "4th"}{" "}
                      year
                    </Button>
                  )
                })}
              </div>
              <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                {orderedSections.map((section) => {
                  const checked = selectedSections.includes(section.id)
                  const enrolled = enrolledBySection.get(section.id)
                  return (
                    <label
                      key={section.id}
                      className={`flex min-h-16 cursor-pointer items-center gap-3 rounded-lg border p-3 transition-colors hover:bg-muted/50 ${checked ? "border-primary bg-primary/5" : enrolled === 0 ? "bg-background text-muted-foreground" : "bg-background"}`}
                    >
                      <input
                        type="checkbox"
                        className="size-5 shrink-0 accent-primary"
                        checked={checked}
                        onChange={() => toggleSectionGroup([section.id])}
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block break-words font-medium">
                          {registrySectionNames.get(section.id) ??
                            section.section_name}
                        </span>
                        <span className="text-sm text-muted-foreground">
                          {yearLabel(section.year_level)} ·{" "}
                          {section.academic_year}
                          {enrolled === undefined
                            ? ""
                            : enrolled === 0
                              ? " · No students yet"
                              : ` · ${enrolled} ${enrolled === 1 ? "student" : "students"}`}
                        </span>
                      </span>
                    </label>
                  )
                })}
              </div>
              {registerAction}
            </>
          )}
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Users className="size-4" />
            Registration Summary
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {registrationQuery.isError && (
            <div className="space-y-2" role="alert">
              <p className="text-sm text-destructive">
                Unable to load current registrations. The registration count may
                be incomplete.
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
          <div className="grid gap-4 sm:grid-cols-3">
            <Stat
              label="Registered"
              value={registrationQuery.isError ? "—" : registered.length}
            />
            <Stat
              label="Selected students"
              value={studentQueries.isError ? "—" : eligibleCount}
            />
            <Stat
              label="To add"
              value={
                registrationQuery.isError || studentQueries.isError
                  ? "—"
                  : missing
              }
            />
          </div>
        </CardContent>
      </Card>
      <div className="flex gap-2">
        <Button variant="outline" asChild>
          <Link to="/events/$eventId" params={{ eventId }}>
            View Event
          </Link>
        </Button>
      </div>
    </div>
  )
}
function Stat({ label, value }: { label: string; value: number | string }) {
  return (
    <div className="rounded-lg border p-4">
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className="mt-1 text-2xl font-semibold">{value}</p>
    </div>
  )
}
