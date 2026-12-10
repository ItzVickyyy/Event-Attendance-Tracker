import { type ActivityEntry, ActivityService } from "@/client"

const AREAS: Record<string, string> = {
  "academic-catalog": "Academic catalog",
  "academic-programs": "Academic programs",
  "academic-registry": "Academic registry",
  "academic-sections": "Sections",
  attendance: "Attendance",
  "attendance-corrections": "Attendance corrections",
  "attendance-sessions": "Attendance sessions",
  "attendee-credentials": "ID credentials",
  "attendee-relationships": "Attendee relationships",
  attendees: "Attendees",
  "class-representatives": "Class representatives",
  "event-registrations": "Event registrations",
  events: "Events",
  "import-batches": "Imports",
  organizations: "Organizations",
  people: "People",
  students: "Students",
  users: "User accounts",
  utils: "System tools",
}

const VERBS: Record<string, [done: string, tried: string]> = {
  POST: ["Submitted", "submit"],
  PUT: ["Updated", "update"],
  PATCH: ["Updated", "update"],
  DELETE: ["Deleted", "delete"],
}

/** An area (the first part of a resource, e.g. "events") in plain words. */
export function areaLabel(root: string) {
  return AREAS[root] ?? root.replace(/-/g, " ")
}

/** The part of the system an action touched, in plain words. */
export function activityArea(entry: ActivityEntry) {
  return areaLabel(entry.resource.split("/")[0])
}

/** "Updated: Events", or "Could not delete: Students". */
export function activityTitle(entry: ActivityEntry) {
  // A change to the signed-in account's own settings is not "user accounts".
  const area = entry.resource.startsWith("users/me")
    ? "Own account"
    : activityArea(entry)
  // A POST to the area itself creates something; a deeper one runs an action.
  const [done, tried] =
    entry.method === "POST" && !entry.resource.includes("/")
      ? ["Added", "add"]
      : (VERBS[entry.method] ?? ["Changed", "change"])
  return entry.outcome === "success"
    ? `${done}: ${area}`
    : `Could not ${tried}: ${area}`
}

export function formatActivityTime(value: string) {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(value))
}

export async function readActivity(query: {
  skip?: number
  limit?: number
  outcome?: "success" | "failure"
  others_only?: boolean
  q?: string
  area?: string
  actor_user_id?: string
  /** Local calendar days, YYYY-MM-DD, both included. */
  date_from?: string
  date_to?: string
}) {
  const response = await ActivityService.readActivity({ query })
  if (!response.data) throw new Error("Unable to load activity")
  return response.data
}

export async function readActivityOptions() {
  const response = await ActivityService.readActivityOptions()
  if (!response.data) throw new Error("Unable to load activity filters")
  return response.data
}
