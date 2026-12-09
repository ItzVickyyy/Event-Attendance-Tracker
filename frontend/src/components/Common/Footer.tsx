import { useState } from "react"

import {
  DevNoteDialog,
  PrivacyDialog,
  TermsDialog,
  VersionDialog,
} from "@/components/Common/InfoDialogs"
import { SITE } from "@/config/site"

type Popup = "version" | "devNote" | "terms" | "privacy" | null

const authLink =
  "rounded-sm text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"

const footerLink = authLink.replace("text-xs", "text-xs sm:text-sm")

const LINKS: { id: Exclude<Popup, null>; label: string }[] = [
  { id: "version", label: "Version" },
  { id: "devNote", label: "Dev Note" },
  { id: "terms", label: "Terms of Use" },
  { id: "privacy", label: "Privacy Policy" },
]

/** In-app footer, laid out like BMIRMS: copyright on the left, version and links on the right. */
export function Footer() {
  const currentYear = new Date().getFullYear()
  const [popup, setPopup] = useState<Popup>(null)
  const close = (open: boolean) => {
    if (!open) setPopup(null)
  }

  // From lg the height is 3.0625rem, the sidebar's "Get help" footer (border + p-2 + h-8 button + p-2), so the two top lines meet.
  return (
    <footer className="border-t px-4 py-2 sm:px-6 sm:py-4 lg:flex lg:h-[3.0625rem] lg:items-center lg:py-0">
      <div className="flex flex-col gap-1 text-center sm:flex-row sm:gap-2 sm:items-center sm:justify-between sm:text-left lg:w-full">
        <p
          className="order-2 min-w-0 text-[0.6875rem] text-muted-foreground sm:order-none sm:text-sm lg:truncate"
          title={`© ${currentYear} ${SITE.brandName}, ${SITE.location}`}
        >
          © {currentYear} {SITE.brandName}, {SITE.location}
        </p>
        <nav
          aria-label="Footer"
          className="order-1 flex flex-wrap items-center justify-center gap-x-3 gap-y-0.5 sm:order-none sm:justify-end sm:gap-x-4 lg:shrink-0 lg:flex-nowrap"
        >
          <span
            className="text-xs text-muted-foreground sm:text-sm"
            data-testid="footer-version"
          >
            Version {__APP_VERSION__}
          </span>
          {LINKS.filter((link) => link.id !== "version").map((link) => (
            <button
              key={link.id}
              type="button"
              className={footerLink}
              onClick={() => setPopup(link.id)}
            >
              {link.label}
            </button>
          ))}
        </nav>
      </div>
      <DevNoteDialog open={popup === "devNote"} onOpenChange={close} />
      <TermsDialog open={popup === "terms"} onOpenChange={close} />
      <PrivacyDialog open={popup === "privacy"} onOpenChange={close} />
    </footer>
  )
}

/** The quieter, centred footer under the sign-in forms (used only by AuthLayout). */
export function AuthFooter() {
  const currentYear = new Date().getFullYear()
  const [popup, setPopup] = useState<Popup>(null)
  const close = (open: boolean) => {
    if (!open) setPopup(null)
  }

  return (
    <footer className="flex flex-col items-center gap-2 px-4 py-4 text-center">
      <nav
        aria-label="Footer"
        className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1"
      >
        {LINKS.map((link, index) => (
          <span key={link.id} className="contents">
            {index > 0 ? (
              <span
                aria-hidden="true"
                className="text-xs text-muted-foreground/80"
              >
                •
              </span>
            ) : null}
            <button
              type="button"
              className={authLink}
              onClick={() => setPopup(link.id)}
            >
              {link.label}
            </button>
          </span>
        ))}
      </nav>
      <p className="text-xs text-muted-foreground/80">
        © {currentYear} {SITE.brandName}, {SITE.location}
      </p>
      <VersionDialog open={popup === "version"} onOpenChange={close} />
      <DevNoteDialog open={popup === "devNote"} onOpenChange={close} />
      <TermsDialog open={popup === "terms"} onOpenChange={close} />
      <PrivacyDialog open={popup === "privacy"} onOpenChange={close} />
    </footer>
  )
}
