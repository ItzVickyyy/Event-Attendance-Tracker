import { AppBackdrop } from "@/components/Common/AppBackdrop"
import { Appearance } from "@/components/Common/Appearance"
import { AuthShowcase } from "@/components/Common/AuthShowcase"
import { FullscreenButton } from "@/components/Common/FullscreenButton"
import { cn } from "@/lib/utils"
import "./auth-layout.css"
import { Footer } from "./Footer"

interface AuthLayoutProps {
  children: React.ReactNode
  /** No card around the content (the Log In page); the other auth pages keep a card on desktop. */
  plain?: boolean
}

/**
 * Desktop (lg and up): the slideshow on the left, the form on a tinted background with quiet
 * shapes on the right. Phone and tablet: unchanged from before, a single column with the theme
 * button at the top, the form in the middle and the footer at the bottom.
 */
export function AuthLayout({ children, plain = false }: AuthLayoutProps) {
  return (
    <div className="grid min-h-svh bg-background lg:grid-cols-[5fr_4fr]">
      <AuthShowcase />

      <div className="relative flex flex-col gap-4 overflow-hidden p-6 md:p-10 lg:bg-muted/50 dark:lg:bg-background">
        <AppBackdrop />
        <div className="relative z-10 flex justify-end gap-2">
          <Appearance />
          <div className="hidden lg:contents">
            <FullscreenButton />
          </div>
        </div>

        <main
          className={cn(
            "relative flex flex-1 items-center justify-center",
            plain && "lg:min-h-[40rem]",
          )}
        >
          <div className="relative w-full max-w-xs lg:max-w-md">
            <div
              className={cn(
                !plain &&
                  "lg:rounded-2xl lg:border lg:bg-card lg:p-9 lg:shadow-xl lg:shadow-primary/5",
              )}
            >
              {children}
            </div>

            {plain ? (
              /* Under the form but outside the centring (absolute), so the form keeps its
                 place. Desktop only. <main> has a minimum height (above) so these fit. */
              <div
                className="auth-rise absolute inset-x-0 top-full mt-8 hidden flex-col items-center gap-4 lg:flex"
                style={{ "--rise-delay": "300ms" } as React.CSSProperties}
                data-testid="auth-notes"
              >
                <div className="h-px w-full bg-border" />
                <p className="text-center text-xs leading-relaxed text-muted-foreground">
                  Authorized CCS Student Council officers only.
                </p>
                <p
                  data-testid="auth-credit"
                  className="w-full rounded-xl border bg-card px-4 py-3 text-center text-[11px] leading-relaxed text-muted-foreground shadow-sm"
                >
                  Event Attendance Tracker is made for the College of Computer
                  Studies Student Council, Laguna State Polytechnic University.
                </p>
              </div>
            ) : null}
          </div>
        </main>

        <div className="relative">
          <Footer />
        </div>
      </div>
    </div>
  )
}
