import type {
  AcademicYearPublic,
  OfficerPositionPublic,
  SectionRegistryRow,
  UserPublic,
  UserRole,
} from "@/client"

export type OfficerPosition = OfficerPositionPublic
export type AcademicYear = AcademicYearPublic
export type AcademicSection = SectionRegistryRow
export type OfficerUser = UserPublic & {
  student_number?: string | null
  organization?: string | null
  position_id?: string | null
  academic_year_id?: string | null
  section_id?: string | null
}
export const superAdminAccountRoles: UserRole[] = ["super_admin", "admin"]
export const adminAccountRoles: UserRole[] = ["student"]
export const positionHierarchy = [
  "President",
  "Vice President",
  "Executive Secretary",
  "Recording Secretary",
  "Treasurer",
  "Auditor",
  "Business Manager",
  "Event Coordinator",
  "PIO for Publication",
  "PIO for Documentation",
  "Creative Designer",
  "BSCS 1st Year Representative",
  "BSCS 2nd Year Representative",
  "BSCS 3rd Year Representative",
  "BSCS 4th Year Representative",
  "BSIT 1st Year Representative",
  "BSIT 2nd Year Representative",
  "BSIT 3rd Year Representative",
  "BSIT 4th Year Representative",
  "SSC CSS Representative",
]
export const comparePositions = (a: OfficerPosition, b: OfficerPosition) => {
  const ai = positionHierarchy.indexOf(a.name)
  const bi = positionHierarchy.indexOf(b.name)
  if (ai < 0 && bi < 0) return a.name.localeCompare(b.name)
  if (ai < 0) return 1
  if (bi < 0) return -1
  return ai - bi
}

export function roleLabel(role: UserRole) {
  switch (role) {
    case "super_admin":
      return "Super Admin"
    case "admin":
      return "Admin"
    case "class_representative":
      return "Class Representative"
    case "student":
      return "Student"
  }
}
