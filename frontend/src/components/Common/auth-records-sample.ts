/* Made-up rows for the sign-in page's Attendance slide. No real student: names are plain
   placeholders and the student numbers are obviously fake. Replace the rows here to change
   what the slide shows; nothing else reads this file. */

export type SampleAttendee = {
  id: number
  first: string
  last: string
  studentNumber: string
  program: "BSCS" | "BSIT"
  section: string
  event: string
  timeIn: string
  method: "NFC card" | "QR code" | "Name search"
}

export const SAMPLE_ATTENDEES: SampleAttendee[] = [
  {
    id: 1,
    first: "Juan",
    last: "Dela Cruz",
    studentNumber: "SAMPLE-0001",
    program: "BSCS",
    section: "BSCS 1-A",
    event: "General Assembly",
    timeIn: "8:02 AM",
    method: "NFC card",
  },
  {
    id: 2,
    first: "Maria",
    last: "Santos",
    studentNumber: "SAMPLE-0002",
    program: "BSIT",
    section: "BSIT 2-B",
    event: "General Assembly",
    timeIn: "8:04 AM",
    method: "QR code",
  },
  {
    id: 3,
    first: "Pedro",
    last: "Reyes",
    studentNumber: "SAMPLE-0003",
    program: "BSCS",
    section: "BSCS 3-A",
    event: "General Assembly",
    timeIn: "8:05 AM",
    method: "NFC card",
  },
  {
    id: 4,
    first: "Ana",
    last: "Garcia",
    studentNumber: "SAMPLE-0004",
    program: "BSIT",
    section: "BSIT 1-C",
    event: "General Assembly",
    timeIn: "8:09 AM",
    method: "Name search",
  },
  {
    id: 5,
    first: "Carlo",
    last: "Mendoza",
    studentNumber: "SAMPLE-0005",
    program: "BSIT",
    section: "BSIT 4-A",
    event: "General Assembly",
    timeIn: "8:11 AM",
    method: "QR code",
  },
  {
    id: 6,
    first: "Liza",
    last: "Bautista",
    studentNumber: "SAMPLE-0006",
    program: "BSCS",
    section: "BSCS 2-B",
    event: "General Assembly",
    timeIn: "8:14 AM",
    method: "NFC card",
  },
]
