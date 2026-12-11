// One set of plain words for an attendance state, used by the Records and Live
// Roster tables, their filters and the CSV. The API values stay as they are.
const LABELS: Record<string, string> = {
  present: "Present",
  time_in_only: "Checked in",
  completed: "Checked in and out",
  incomplete: "No time-out",
  absent: "Absent",
}

export function attendanceLabel(value: string): string {
  const known = LABELS[value.toLowerCase()]
  if (known) return known
  const text = value.replace(/_/g, " ")
  return text.charAt(0).toLocaleUpperCase() + text.slice(1)
}
