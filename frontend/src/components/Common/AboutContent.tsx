import {
  CalendarDays,
  ClipboardList,
  Download,
  GraduationCap,
  History,
  LogIn,
  type LucideIcon,
  ScanLine,
  ShieldCheck,
  Users,
  WifiOff,
} from "lucide-react"
import type { ReactNode } from "react"

import { SITE } from "@/config/site"
import { cn } from "@/lib/utils"

/**
 * The body of the "About this system" popup (opened from the sign-in page). Plain information:
 * nothing here reads the database or needs a sign-in. Shown inside `InfoDialog` (InfoDialogs.tsx).
 */

const eyebrow = "text-xs font-semibold uppercase tracking-[0.14em] text-brand"

function IconTile({ icon: Icon }: { icon: LucideIcon }) {
  return (
    <span
      aria-hidden="true"
      className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-brand/10 text-brand"
    >
      <Icon className="size-5" />
    </span>
  )
}

function Card({
  children,
  className,
}: {
  children: ReactNode
  className?: string
}) {
  return (
    <section className={cn("rounded-2xl border bg-card p-5 sm:p-6", className)}>
      {children}
    </section>
  )
}

const FEATURES: { icon: LucideIcon; title: string; text: string }[] = [
  {
    icon: CalendarDays,
    title: "Events and sessions",
    text: "Each event has its own attendance sessions, such as time in and time out.",
  },
  {
    icon: ScanLine,
    title: "NFC, QR and name search",
    text: "Tap a card, scan a code, or find the attendee by name or student number.",
  },
  {
    icon: WifiOff,
    title: "Works without a signal",
    text: "A scanning phone keeps the roster and its scans, and sends them when it is back online.",
  },
  {
    icon: Users,
    title: "Students and sections",
    text: "Programs, sections and student lists, kept up to date by the class representatives.",
  },
  {
    icon: History,
    title: "Who recorded what",
    text: "Each check-in keeps the account that took it, and corrections keep a reason and the earlier time.",
  },
  {
    icon: Download,
    title: "Exports",
    text: "Attendance as a CSV file, and section lists for administrators.",
  },
]

const STEPS: { icon: LucideIcon; title: string; text: string }[] = [
  {
    icon: LogIn,
    title: "Sign in",
    text: "With the officer account an administrator gave you.",
  },
  {
    icon: CalendarDays,
    title: "Open the event",
    text: "Choose the event and the session, such as time in.",
  },
  {
    icon: ScanLine,
    title: "Check in",
    text: "Tap the card, scan the code, or search for the name.",
  },
  {
    icon: ClipboardList,
    title: "See who came",
    text: "Present, late, and who has not timed out.",
  },
  {
    icon: ShieldCheck,
    title: "Review",
    text: "Correct a record with a reason, and export the list.",
  },
]

const ATTENDEES = ["Student", "Faculty", "Staff", "Parent or guardian", "Guest"]

function Bullets({ items }: { items: string[] }) {
  return (
    <ul className="list-disc space-y-1.5 pl-5">
      {items.map((item) => (
        <li key={item}>{item}</li>
      ))}
    </ul>
  )
}

export function AboutContent() {
  return (
    <div className="space-y-5" data-testid="about-content">
      {/* Banner */}
      <section className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-primary to-primary/80 px-6 py-8 text-primary-foreground sm:px-9 sm:py-10">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-16 -top-20 size-72 rounded-full border border-primary-foreground/10"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-4 top-10 size-56 rounded-full border border-primary-foreground/10"
        />
        <div className="relative max-w-2xl space-y-3">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] opacity-70">
            About the system
          </p>
          <h3 className="text-2xl font-bold leading-tight tracking-tight sm:text-3xl">
            Every event recorded. Every attendee counted.
          </h3>
          <p className="text-sm leading-6 opacity-90 sm:text-base sm:leading-7">
            Attendance for {SITE.fullName} events, {SITE.location}. A card tap,
            a QR code or a name search replaces the paper sign-in sheet, and
            every record stays in one list.
          </p>
        </div>
      </section>

      {/* The system, and who it is made for */}
      <div className="grid gap-5 lg:grid-cols-[3fr_2fr]">
        <Card>
          <p className={eyebrow}>Our system</p>
          <h3 className="mt-1 text-xl font-semibold leading-snug">
            {SITE.systemName}
          </h3>
          <p className="mt-3 text-muted-foreground">
            A web app for council officers and class representatives. It keeps
            the student and section lists, records attendance at each event
            session, and shows who came, who was late and who has not timed out.
          </p>
          <div className="my-5 h-px bg-border" />
          <ul className="grid gap-x-5 gap-y-5 sm:grid-cols-2 xl:grid-cols-3">
            {FEATURES.map((feature) => (
              <li key={feature.title} className="space-y-2">
                <IconTile icon={feature.icon} />
                <p className="font-semibold">{feature.title}</p>
                <p className="text-sm text-muted-foreground">{feature.text}</p>
              </li>
            ))}
          </ul>
        </Card>

        <Card className="bg-muted/40">
          <img
            src={SITE.logo}
            alt=""
            className="size-14 rounded-full bg-white object-contain p-1.5 shadow-sm"
          />
          <p className={cn(eyebrow, "mt-4")}>Made for</p>
          <h3 className="mt-1 text-xl font-semibold">{SITE.brandName}</h3>
          <p className="mt-1 text-xs font-semibold uppercase tracking-wide text-brand/90">
            {SITE.fullName}
          </p>
          <p className="mt-3 text-muted-foreground">
            The council runs events for the students of the College of Computer
            Studies, {SITE.location}. This system takes their attendance.
          </p>
          <p className="mt-4 flex items-start gap-3 rounded-lg bg-brand/10 px-3 py-2.5 text-sm">
            <GraduationCap
              aria-hidden="true"
              className="mt-0.5 size-4 shrink-0"
            />
            <span>Developed by {SITE.developedBy}</span>
          </p>
        </Card>
      </div>

      {/* How it works */}
      <Card>
        <p className={eyebrow}>How it works</p>
        <h3 className="mt-1 text-xl font-semibold">
          From the door of the event to the attendance list
        </h3>
        <ol className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-5">
          {STEPS.map((step, index) => (
            <li key={step.title} className="flex gap-3 lg:flex-col">
              <span
                aria-hidden="true"
                className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-semibold text-primary-foreground"
              >
                {index + 1}
              </span>
              <div className="space-y-0.5">
                <p className="font-semibold">{step.title}</p>
                <p className="text-sm text-muted-foreground">{step.text}</p>
              </div>
            </li>
          ))}
        </ol>
      </Card>

      {/* Attendees */}
      <Card>
        <p className={eyebrow}>Who can be checked in</p>
        <h3 className="mt-1 text-xl font-semibold">
          Kinds of attendees the system records
        </h3>
        <ul className="mt-4 flex flex-wrap gap-2">
          {ATTENDEES.map((name) => (
            <li
              key={name}
              className="rounded-full border bg-muted/50 px-3 py-1 text-sm font-medium"
            >
              {name}
            </li>
          ))}
        </ul>
        <p className="mt-3 text-sm text-muted-foreground">
          Each check-in is kept with its event, session and time.
        </p>
      </Card>

      {/* Users and protection */}
      <div className="grid gap-5 md:grid-cols-2">
        <Card>
          <p className={eyebrow}>Who can use it</p>
          <h3 className="mt-1 text-xl font-semibold">Council officers</h3>
          <p className="mt-3 text-muted-foreground">
            Sign in with an officer account. What you can open depends on your
            role.
          </p>
          <div className="mt-4 grid gap-2">
            <div className="rounded-lg border px-3 py-2.5">
              <p className="font-semibold">Administrator</p>
              <p className="text-sm text-muted-foreground">
                Manages events, students, sections, accounts and exports.
              </p>
            </div>
            <div className="rounded-lg border px-3 py-2.5">
              <p className="font-semibold">Class representative</p>
              <p className="text-sm text-muted-foreground">
                Keeps the list of an assigned section and records attendance.
              </p>
            </div>
            <div className="rounded-lg border px-3 py-2.5">
              <p className="font-semibold">Scanning</p>
              <p className="text-sm text-muted-foreground">
                A separate permission, given to an account by an administrator.
              </p>
            </div>
          </div>
        </Card>

        <Card>
          <p className={eyebrow}>Data protection</p>
          <h3 className="mt-1 text-xl font-semibold">
            Student information is handled with care
          </h3>
          <div className="mt-3">
            <Bullets
              items={[
                "Every sign-in needs an email and a password. Do not share yours.",
                "Each check-in keeps the account that recorded it.",
                "A correction keeps its reason and the earlier time instead of replacing it.",
                "Passwords are stored only in hashed form.",
                "See the Terms of Use and the Privacy Policy at the bottom of the page.",
              ]}
            />
          </div>
        </Card>
      </div>

      {/* Requirements, and what it is not */}
      <div className="grid gap-5 md:grid-cols-2">
        <Card>
          <p className={eyebrow}>Scanning with a phone</p>
          <h3 className="mt-1 text-xl font-semibold">What NFC needs</h3>
          <p className="mt-3 text-muted-foreground">
            Tapping a card works only in Chromium-based browsers on Android, and
            only over a secure (HTTPS) address. QR scanning and name search work
            wherever the page opens.
          </p>
        </Card>

        <Card>
          <p className={eyebrow}>Good to know</p>
          <h3 className="mt-1 text-xl font-semibold">What it does not do</h3>
          <div className="mt-3">
            <Bullets
              items={[
                "It is not connected to the university's student ID system.",
                "It never writes to a student's ID card; it only reads the card's number.",
                "It is not a public website: you need an officer account.",
              ]}
            />
          </div>
        </Card>
      </div>

      <p className="px-1 text-sm text-muted-foreground">
        Made for {SITE.brandName} by {SITE.developedBy}. See the Dev Note, the
        Terms of Use and the Privacy Policy at the bottom of the page.
      </p>
    </div>
  )
}
