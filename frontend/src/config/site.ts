/**
 * Single source of truth for the system's branding. The logo is stored under
 * `public/assets/images`.
 */
export const SITE = {
  /** Short name used in the sign-in footer copyright line */
  brandName: "CCS Student Council",
  /** Full official name, used in headings and popups */
  fullName: "College of Computer Studies Student Council",
  /** University line (the campus is not named: it has not been confirmed) */
  location: "Laguna State Polytechnic University",
  /** Name of the system shown in headings */
  systemName: "Event Attendance Tracker",
  /** Council logo from the repository's public assets folder. */
  logo: "/assets/images/CCS-SC_Logo_Maroon.webp",
  developedBy: "Vic John O. Salen Jr.",
} as const
