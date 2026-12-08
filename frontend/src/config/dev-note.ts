/**
 * People named in the "Dev Note" popup. Edit this file to add a person or change a role; the popup
 * in components/Common/InfoDialogs.tsx reads it and nothing else needs to change.
 */
export type DevNotePerson = {
  name: string
  role: string
  /** One plain sentence about what this person did for the system. */
  contribution: string
  /** GitHub address without https://, shown as plain text. */
  github?: string
}

export const DEV_TEAM: readonly DevNotePerson[] = [
  {
    name: "Vic John O. Salen Jr.",
    role: "Developer",
    contribution:
      "Designed and built the system: events, attendance by NFC, QR or name search, the offline scanner and the officer accounts.",
    github: "github.com/ItzVickyyy",
  },
]
