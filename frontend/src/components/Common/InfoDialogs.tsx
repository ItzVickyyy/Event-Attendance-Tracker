import {
  Info,
  type LucideIcon,
  MessageSquareText,
  ScrollText,
  ShieldCheck,
  Tag,
} from "lucide-react"
import type { ReactNode } from "react"

import { AboutContent } from "@/components/Common/AboutContent"
import {
  modalBody,
  modalFooter,
  modalHeader,
  modalShell,
} from "@/components/Common/ModalLayout"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { DEV_TEAM, type DevNotePerson } from "@/config/dev-note"
import { SITE } from "@/config/site"
import { cn } from "@/lib/utils"

type DialogProps = { open: boolean; onOpenChange: (open: boolean) => void }

const widths = {
  /** Short pages such as Version. */
  md: "sm:max-w-md",
  /** Every reading page (Terms, Privacy, Dev Note) shares this one width. */
  lg: "sm:max-w-5xl",
  /** The About page on the sign-in screen: wider, to give its cards room. */
  xl: "sm:max-w-7xl",
} as const

/** The corner X: a bordered box, as on the BMIRMS pop-ups. */
const closeBox =
  "right-3 top-3 border border-input bg-background text-foreground shadow-xs sm:right-3 sm:top-3 [&_svg]:size-5"

/**
 * One shared shell so every information popup looks, closes, scrolls and traps focus the same way.
 * The header and the Close button stay in place while only the text scrolls (see ModalLayout).
 * `flushTop` removes the top padding of the body for pages that start with a sticky contents bar.
 */
export function InfoDialog({
  open,
  onOpenChange,
  title,
  description,
  icon: Icon,
  size = "lg",
  flushTop = false,
  bare = false,
  children,
}: DialogProps & {
  title: string
  description?: string
  icon?: LucideIcon
  size?: keyof typeof widths
  flushTop?: boolean
  /** No visible header or footer bar: only the content and the X in the corner (the title is still read aloud). */
  bare?: boolean
  children: ReactNode
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className={cn(modalShell, widths[size])}
        closeClassName={closeBox}
      >
        <DialogHeader className={bare ? "sr-only" : modalHeader}>
          <div className="flex items-center gap-3 text-left">
            {Icon ? (
              <span
                aria-hidden="true"
                className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-brand/10 text-brand"
              >
                <Icon className="size-5" />
              </span>
            ) : null}
            <div className="min-w-0 space-y-0.5">
              <DialogTitle className="text-lg leading-tight">
                {title}
              </DialogTitle>
              {description ? (
                <DialogDescription className="text-xs sm:text-sm">
                  {description}
                </DialogDescription>
              ) : (
                <DialogDescription className="sr-only">
                  {title}
                </DialogDescription>
              )}
            </div>
          </div>
        </DialogHeader>
        <div
          className={cn(
            modalBody,
            "space-y-5 text-sm leading-6",
            flushTop && "pt-0",
          )}
        >
          {children}
        </div>
        {bare ? null : (
          <div className={cn(modalFooter, "flex justify-end")}>
            <Button
              type="button"
              variant="outline"
              data-testid="info-close"
              className="h-11 border-2 border-brand/60 font-semibold text-brand shadow-sm"
              onClick={() => onOpenChange(false)}
            >
              Close
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}

function Section({
  title,
  children,
  className,
}: {
  title: string
  children: ReactNode
  className?: string
}) {
  return (
    <section className={cn("space-y-1.5", className)}>
      <h3 className="font-semibold text-brand">{title}</h3>
      {children}
    </section>
  )
}

function Bullets({ items }: { items: ReactNode[] }) {
  return (
    <ul className="list-disc space-y-1 pl-5">
      {items.map((item, index) => (
        <li key={index}>{item}</li>
      ))}
    </ul>
  )
}

/** A quiet highlighted note, with a thin marker on the left. */
function Callout({ children }: { children: ReactNode }) {
  return (
    <p
      role="note"
      className="rounded-md border-l-2 border-brand bg-muted/60 px-3 py-2 text-sm"
    >
      {children}
    </p>
  )
}

/* ------------------------------------------------------------------ */
/* Long reading pages (Terms of Use, Privacy Policy)                  */
/* ------------------------------------------------------------------ */

type LegalSection = {
  id: string
  title: string
  /** Short label for the contents bar. */
  short: string
  body: ReactNode
}

/** Numbered sections with a contents bar that stays at the top while the text scrolls. */
function LegalDocument({
  prefix,
  sections,
}: {
  prefix: string
  sections: LegalSection[]
}) {
  const jump = (id: string) => {
    const element = document.getElementById(`${prefix}-${id}`)
    if (!element) return
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    element.scrollIntoView({
      behavior: reduce ? "auto" : "smooth",
      block: "start",
    })
  }

  return (
    <>
      <nav
        aria-label="Sections"
        className="sticky top-0 z-10 -mx-5 border-b bg-background px-5 sm:-mx-6 sm:px-6"
      >
        <ul className="flex gap-1.5 overflow-x-auto py-1.5">
          {sections.map((section, index) => (
            <li key={section.id} className="shrink-0">
              <button
                type="button"
                aria-label={`${index + 1}. ${section.title}`}
                onClick={() => jump(section.id)}
                className="min-h-11 whitespace-nowrap rounded-full border px-3 text-xs text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {index + 1}. {section.short}
              </button>
            </li>
          ))}
        </ul>
      </nav>
      <div className="space-y-6">
        {sections.map((section, index) => (
          <section
            key={section.id}
            id={`${prefix}-${section.id}`}
            className="scroll-mt-16 space-y-2"
          >
            <h3 className="flex items-baseline gap-2 font-semibold">
              <span className="text-brand tabular-nums">{index + 1}.</span>
              {section.title}
            </h3>
            {section.body}
          </section>
        ))}
      </div>
    </>
  )
}

const NOT_REVIEWED =
  "This text was written by the developer. It has not been reviewed by the university or by a lawyer."

export function TermsDialog(props: DialogProps) {
  const sections: LegalSection[] = [
    {
      id: "about",
      title: "About these terms",
      short: "About",
      body: (
        <>
          <p>
            These terms explain the rules for using the {SITE.systemName}. By
            signing in, you agree to follow them. If you do not agree, do not
            use the system.
          </p>
          <Callout>{NOT_REVIEWED}</Callout>
        </>
      ),
    },
    {
      id: "who",
      title: "Who may use the system",
      short: "Who may use it",
      body: (
        <>
          <p>
            The system is for the officers and class representatives of the{" "}
            {SITE.fullName}, and for others the council has given an account.
            Each account has a role:
          </p>
          <Bullets
            items={[
              "Administrator (admin or super admin): manages events, students, sections, accounts and reports.",
              "Class representative: keeps the student list of an assigned section and records attendance.",
              "Student: a limited account.",
              "Scanning (recording check-ins with a phone) is a separate permission that an administrator turns on for an account.",
            ]}
          />
          <p>
            Do not use another person's account, and do not try to reach pages
            or data your role does not allow.
          </p>
        </>
      ),
    },
    {
      id: "account",
      title: "Your account",
      short: "Your account",
      body: (
        <Bullets
          items={[
            "Your account is for you only. Do not share your email or password.",
            "Keep your password private. If you think someone else knows it, tell an administrator right away.",
            "If you are given a temporary password, change it when you first sign in.",
            "Sign out when you leave a shared phone or computer.",
            "You are responsible for what is done under your account.",
          ]}
        />
      ),
    },
    {
      id: "use",
      title: "How you may use the system",
      short: "How to use it",
      body: (
        <>
          <p>Use the system only for council work, such as:</p>
          <Bullets
            items={[
              "planning events and their attendance sessions,",
              "checking attendees in by NFC card, QR code or name search,",
              "keeping student and section lists up to date,",
              "reviewing attendance and exporting it for the council's own use.",
            ]}
          />
        </>
      ),
    },
    {
      id: "not",
      title: "What you must not do",
      short: "Not allowed",
      body: (
        <Bullets
          items={[
            "Record attendance for someone who is not present, or change a record without a real reason.",
            "Copy, share or post student information, QR codes or card numbers outside the council's work.",
            "Write down or pass on another person's NFC card number or QR code.",
            "Try to break, overload or get around the system.",
            "Enter false information.",
          ]}
        />
      ),
    },
    {
      id: "records",
      title: "Attendance records",
      short: "Records",
      body: (
        <>
          <p>
            A check-in is saved with the event, the session, the time and how it
            was taken (NFC card, QR code or name search). When a record is
            corrected, the correction is kept with the reason, so the earlier
            value is not lost.
          </p>
          <p>
            A scan made while the phone is offline is kept on that phone and is
            sent when the connection returns. It counts only after the system
            has accepted it, and a duplicate may be marked as one.
          </p>
        </>
      ),
    },
    {
      id: "changes",
      title: "Changes, problems and ending access",
      short: "Changes",
      body: (
        <>
          <p>
            An administrator may turn off an account that is misused or no
            longer needed. These terms may change when the system changes; the
            version at the bottom of the sign-in page tells you which copy you
            are using. If something is wrong, tell an administrator or the
            developer (see Dev Note).
          </p>
          <p className="text-muted-foreground">
            Developed by {SITE.developedBy}.
          </p>
        </>
      ),
    },
  ]
  return (
    <InfoDialog
      {...props}
      icon={ScrollText}
      title="Terms of Use"
      description={SITE.systemName}
      flushTop
    >
      <LegalDocument prefix="terms" sections={sections} />
    </InfoDialog>
  )
}

export function PrivacyDialog(props: DialogProps) {
  const sections: LegalSection[] = [
    {
      id: "about",
      title: "About this policy",
      short: "About",
      body: (
        <>
          <p>
            This page says what information the {SITE.systemName} keeps, why,
            and who can see it. It is meant to be read by council officers and
            by the students whose attendance is recorded.
          </p>
          <Callout>{NOT_REVIEWED}</Callout>
        </>
      ),
    },
    {
      id: "collect",
      title: "What the system keeps",
      short: "What it keeps",
      body: (
        <Bullets
          items={[
            "Student and attendee details: name, optional contact number and email, student number, program, section and academic status.",
            "Attendance: the event, the session, time in and time out, status, how it was taken (NFC card, QR code or name search), whether it was late, and which account recorded it.",
            "Corrections: who changed a record, the reason, and the old and new times.",
            "Check-in credentials: the NFC card number and the QR code value linked to a student.",
            "Officer accounts: name, email and role. Passwords are stored only in hashed form.",
          ]}
        />
      ),
    },
    {
      id: "why",
      title: "Why it is kept",
      short: "Why",
      body: (
        <p>
          The information is used to record who came to council events, to show
          officers who was present, late or has not timed out, and to prepare
          attendance lists. It is not used for advertising.
        </p>
      ),
    },
    {
      id: "who",
      title: "Who can see it",
      short: "Who sees it",
      body: (
        <>
          <p>
            What an account can see depends on its role. Administrators can see
            the student, event and attendance records. A class representative
            works with the section assigned to them. A phone used for scanning
            receives a copy of the roster of the event being scanned.
          </p>
          <p>
            The system does not publish attendance or student lists. Do not
            share exports outside the council's work.
          </p>
        </>
      ),
    },
    {
      id: "phone",
      title: "What is kept on a phone",
      short: "On a phone",
      body: (
        <p>
          To scan without a signal, a phone keeps a copy of the event roster and
          the scans not yet sent, in the browser's own storage, separately for
          each account. Signing out and clearing the browser's site data removes
          them. Do not scan on a phone you do not trust.
        </p>
      ),
    },
    {
      id: "services",
      title: "Other services",
      short: "Other services",
      body: (
        <p>
          The section pages that show or download a QR image currently send the
          code value to an outside image service (api.qrserver.com). Treat
          students' QR codes as private and do not display them on a shared or
          public computer.
        </p>
      ),
    },
    {
      id: "keep",
      title: "How long it is kept",
      short: "How long",
      body: (
        <p>
          The council has not decided a retention period yet. Until it does,
          records are kept and are not deleted automatically. Ask an
          administrator if you want information about you reviewed or removed.
        </p>
      ),
    },
    {
      id: "rights",
      title: "Your rights and questions",
      short: "Your rights",
      body: (
        <p>
          You may ask what the system holds about you, and ask for a mistake to
          be corrected. The Data Privacy Act of 2012 (Republic Act No. 10173)
          gives you these rights. Tell an administrator, or the developer (see
          Dev Note).
        </p>
      ),
    },
  ]
  return (
    <InfoDialog
      {...props}
      icon={ShieldCheck}
      title="Privacy Policy"
      description={SITE.systemName}
      flushTop
    >
      <LegalDocument prefix="privacy" sections={sections} />
    </InfoDialog>
  )
}

export function VersionDialog(props: DialogProps) {
  const known = __APP_COMMIT__ !== "unknown"
  const row = "grid grid-cols-[6rem_1fr] gap-x-4 px-3 py-2.5"
  return (
    <InfoDialog
      {...props}
      icon={Tag}
      size="md"
      title="Version"
      description={SITE.systemName}
    >
      <dl className="divide-y rounded-lg border">
        <div className={row}>
          <dt className="text-muted-foreground">Version</dt>
          <dd className="font-medium">{__APP_VERSION__}</dd>
        </div>
        {known ? (
          <div className={row}>
            <dt className="text-muted-foreground">Release</dt>
            <dd className="min-w-0 font-medium">
              <span className="font-mono" data-testid="version-commit">
                {__APP_COMMIT__}
              </span>
            </dd>
          </div>
        ) : null}
        <div className={row}>
          <dt className="text-muted-foreground">Built on</dt>
          <dd className="font-medium">{__BUILD_DATE__}</dd>
        </div>
        <div className={row}>
          <dt className="text-muted-foreground">Developed by</dt>
          <dd className="font-medium">{SITE.developedBy}</dd>
        </div>
      </dl>
      <p className="text-xs text-muted-foreground">
        Quote the version when you report a problem.
      </p>
    </InfoDialog>
  )
}

export function AboutDialog(props: DialogProps) {
  return (
    <InfoDialog
      {...props}
      icon={Info}
      title="About this system"
      description={`${SITE.brandName}, ${SITE.location}`}
      size="xl"
      bare
    >
      <AboutContent />
    </InfoDialog>
  )
}

function PersonList({ people }: { people: readonly DevNotePerson[] }) {
  return (
    <ul className="space-y-2">
      {people.map((person) => (
        <li key={person.name} className="rounded-lg border bg-card px-3 py-2.5">
          <p className="font-semibold">{person.name}</p>
          <p className="text-xs text-muted-foreground">{person.role}</p>
          <p className="mt-1">{person.contribution}</p>
          {person.github ? (
            <p className="mt-1 font-mono text-xs text-muted-foreground">
              {person.github}
            </p>
          ) : null}
        </li>
      ))}
    </ul>
  )
}

export function DevNoteDialog(props: DialogProps) {
  return (
    <InfoDialog
      {...props}
      icon={MessageSquareText}
      title="Dev Note"
      description="The story behind the system"
    >
      <Section title="Why it exists">
        <p>
          Council events were taken down on paper sign-in sheets: slow at the
          door, easy to lose, and hard to add up afterwards. The{" "}
          {SITE.systemName} was built so that a card tap, a QR code or a name
          search records the attendee, and every record ends up in one list.
        </p>
      </Section>
      <Section title="What it is built to do">
        <p>
          Take attendance at each session of an event, keep working when the
          signal drops, and keep a name and a time with every record and every
          correction. Student information is sensitive, so tests and demos use
          made-up data only.
        </p>
      </Section>
      <Section title="What is still open">
        <p>
          Some things have not been decided or built yet, such as how long
          records are kept, printable and PDF attendance reports, and a link to
          the university's student ID system. If something is wrong or missing,
          tell an administrator so the next version can be better.
        </p>
      </Section>
      <Section title="The developer">
        <PersonList people={DEV_TEAM} />
      </Section>
    </InfoDialog>
  )
}
