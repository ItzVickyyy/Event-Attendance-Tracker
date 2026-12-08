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

const footerLink = authLink.replace("text-xs", "text-sm")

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

  return (
    <footer className="border-t px-4 py-4 sm:px-6">
      <div className="flex flex-col gap-2 text-center sm:flex-row sm:items-center sm:justify-between sm:text-left">
        <p className="text-sm text-muted-foreground">
          © {currentYear} {SITE.brandName}, {SITE.location}
        </p>
        <nav
          aria-label="Footer"
          className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 sm:justify-end"
        >
          <span
            className="text-sm text-muted-foreground"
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
