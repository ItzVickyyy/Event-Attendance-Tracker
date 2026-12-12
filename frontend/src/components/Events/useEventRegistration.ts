import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useEffect, useMemo, useRef, useState } from "react"
import {
  AcademicRegistryService,
  AcademicSectionsService,
  type EventPublic,
  EventRegistrationsService,
  EventsService,
  StudentsService,
} from "@/client"
import { eventRosterRelatedQueryKeys } from "@/lib/eventRosterQueryKeys"
import { registrySectionNameMap } from "./sectionNames"

export function getYearNumber(
  yearLevel: string | number | null | undefined,
): number | null {
  const match = String(yearLevel ?? "").match(/[1-4]/)
  return match ? Number(match[0]) : null
}

// The data already says "1st Year"; only a bare number needs "Year".
export const yearLabel = (yearLevel: string | number | null | undefined) =>
  /year/i.test(String(yearLevel ?? ""))
    ? String(yearLevel)
    : `Year ${yearLevel}`

// Eligible sections (saved on their own after a short pause) and the
// registrations of one event. Shared by the Registration page and the card on
// the event page.
export function useEventRegistration(eventId: string) {
  const queryClient = useQueryClient()
  const [selectedSections, setSelectedSections] = useState<string[]>([])
  const hydratedEventRef = useRef<string | null>(null)
  const autoSaveReadyRef = useRef(false)
  // Serialize eligible-section saves so slower requests cannot overwrite newer choices.
  const sectionSaveQueueRef = useRef<Promise<unknown>>(Promise.resolve())
  const eventQuery = useQuery({
    queryKey: ["event", eventId],
    // The raw event, the same shape the event page stores under this key.
    queryFn: async () =>
      (
        await EventsService.readEvent({
          path: { event_id: eventId },
          throwOnError: true,
        })
      ).data,
  })
  const sectionsQuery = useQuery({
    queryKey: ["sections", "registration"],
    queryFn: () =>
      AcademicSectionsService.sectionsReadAcademicSections({
        query: { skip: 0, limit: 200 },
      }),
  })
  const registrySectionsQuery = useQuery({
    queryKey: ["academicRegistrySections"],
    queryFn: () => AcademicRegistryService.registryReadSections(),
  })
  const registrationQuery = useQuery({
    queryKey: ["eventRegistrations", eventId],
    queryFn: () =>
      EventRegistrationsService.registrationsReadEventRegistrations({
        query: { event_id: eventId, skip: 0, limit: 1000 },
      }),
  })
  const registrationPayload = registrationQuery.data?.data as unknown
  const registered = Array.isArray(registrationPayload)
    ? registrationPayload
    : registrationPayload &&
        typeof registrationPayload === "object" &&
        "data" in registrationPayload &&
        Array.isArray(registrationPayload.data)
      ? registrationPayload.data
      : []
  const eventResponse = eventQuery.data as unknown as
    | { data?: EventPublic }
    | EventPublic
    | undefined
  const event =
    eventResponse && "event_name" in eventResponse
      ? eventResponse
      : eventResponse?.data
  useEffect(() => {
    if (!eventQuery.isSuccess || hydratedEventRef.current === eventId) return
    autoSaveReadyRef.current = false
    setSelectedSections(event?.eligible_section_ids ?? [])
    hydratedEventRef.current = eventId
  }, [eventId, eventQuery.isSuccess, event?.eligible_section_ids])
  const studentQueries = useQuery({
    queryKey: ["registrationStudents", selectedSections],
    enabled: selectedSections.length > 0,
    queryFn: async () => {
      const results = await Promise.all(
        selectedSections.map((sectionId) =>
          StudentsService.readStudents({
            query: { section_id: sectionId, skip: 0, limit: 1000 },
          }),
        ),
      )
      return results.flatMap((result) =>
        Array.isArray(result.data?.data) ? result.data.data : [],
      )
    },
  })
  const persistEligibleSections = (sectionIds: string[]) => {
    const save = sectionSaveQueueRef.current.then(() =>
      EventsService.updateEvent({
        path: { event_id: eventId },
        body: { eligible_section_ids: sectionIds },
      }),
    )
    sectionSaveQueueRef.current = save.then(
      () => undefined,
      () => undefined,
    )
    return save
  }
  const saveSectionsMutation = useMutation({
    meta: { skipGlobalInvalidation: true },
    mutationFn: persistEligibleSections,
    // Saving sections also updates who is registered.
    onSuccess: () =>
      Promise.all(
        [["event", eventId], ...eventRosterRelatedQueryKeys(eventId)].map(
          (queryKey) => queryClient.invalidateQueries({ queryKey }),
        ),
      ),
  })
  useEffect(() => {
    if (hydratedEventRef.current !== eventId) return
    if (!autoSaveReadyRef.current) {
      autoSaveReadyRef.current = true
      return
    }
    const timeout = window.setTimeout(() => {
      saveSectionsMutation.mutate(selectedSections)
    }, 350)
    return () => window.clearTimeout(timeout)
  }, [eventId, selectedSections, saveSectionsMutation.mutate])
  const mutation = useMutation({
    meta: { skipGlobalInvalidation: true },
    mutationFn: async () => {
      await persistEligibleSections(selectedSections)
      const existing = new Set(registered.map((item) => item.attendee_id))
      const students = (studentQueries.data ?? []).filter(
        (student) => student.attendee_id && !existing.has(student.attendee_id),
      )
      for (const student of students)
        await EventRegistrationsService.registrationsCreateEventRegistration({
          body: {
            event_id: eventId,
            attendee_id: student.attendee_id!,
            registration_status: "registered",
          },
        })
      return students.length
    },
    onSuccess: async () => {
      await Promise.all(
        eventRosterRelatedQueryKeys(eventId).map((queryKey) =>
          queryClient.invalidateQueries({ queryKey }),
        ),
      )
    },
  })
  const students = studentQueries.data ?? []
  const sections = sectionsQuery.data?.data.data ?? []
  const registrySections = registrySectionsQuery.data?.data.data ?? []
  const enrolledBySection = new Map(
    registrySections.map((section) => [section.id, section.enrolled]),
  )
  const registrySectionNames = registrySectionNameMap(registrySections)
  // Course first, then section name with numbers in order (1A, 1B, 2A ...).
  const orderedSections = [...sections].sort((a, b) =>
    (registrySectionNames.get(a.id) ?? a.section_name).localeCompare(
      registrySectionNames.get(b.id) ?? b.section_name,
      undefined,
      { numeric: true },
    ),
  )
  const allSectionsSelected =
    sections.length > 0 &&
    sections.every((section) => selectedSections.includes(section.id))
  const toggleSectionGroup = (sectionIds: string[]) => {
    setSelectedSections((current) => {
      const allSelected =
        sectionIds.length > 0 && sectionIds.every((id) => current.includes(id))
      return allSelected
        ? current.filter((id) => !sectionIds.includes(id))
        : [...new Set([...current, ...sectionIds])]
    })
  }
  const eligibleCount = useMemo(
    () => students.filter((student) => student.attendee_id).length,
    [students],
  )
  const missing = Math.max(
    0,
    eligibleCount -
      students.filter(
        (student) =>
          student.attendee_id &&
          registered.some((item) => item.attendee_id === student.attendee_id),
      ).length,
  )
  return {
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
    students,
    sections,
    enrolledBySection,
    registrySectionNames,
    orderedSections,
    allSectionsSelected,
    toggleSectionGroup,
    eligibleCount,
    missing,
  }
}
