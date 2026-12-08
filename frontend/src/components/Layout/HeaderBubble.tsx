import { useEffect, useState } from "react"

// Timing copied from BMIRMS: one message shows for SHOW_MS, hides for HIDE_MS,
// then the next one shows.
const FIRST_DELAY_MS = 1500
const SHOW_MS = 4000
const HIDE_MS = 2500

/**
 * A few words at a time, on a loop. Stops (and hides) while `paused` is true,
 * for example while the notification list is open.
 */
export function useBubbleLoop(messages: string[], paused: boolean) {
  const [shown, setShown] = useState(0)
  const [visible, setVisible] = useState(false)
  const count = messages.length

  useEffect(() => {
    if (count === 0 || paused) {
      setVisible(false)
      return
    }
    const wait = visible ? SHOW_MS : shown === 0 ? FIRST_DELAY_MS : HIDE_MS
    const timer = window.setTimeout(() => {
      if (visible) {
        setVisible(false)
      } else {
        setShown((n) => n + 1)
        setVisible(true)
      }
    }, wait)
    return () => window.clearTimeout(timer)
  }, [count, paused, visible, shown])

  const text = count === 0 ? "" : messages[Math.max(shown - 1, 0) % count]
  return { text, visible: visible && count > 0 }
}

type HeaderBubbleProps = {
  text: string
  visible: boolean
  testId: string
  /** Which edge of its button the bubble lines up with (it grows the other way). */
  align: "right" | "left"
  /** Phone only: the bubble sits under the top bar, so each one needs its own row. */
  phoneTop: string
  /** True for the looping bubble: it is not drawn at all for "reduce motion". */
  hideOnReducedMotion?: boolean
}

/**
 * A small dark bubble under a top bar button, like the BMIRMS one. The parent
 * must be `relative`. On phones it is fixed under the bar instead.
 */
export function HeaderBubble({
  text,
  visible,
  testId,
  align,
  phoneTop,
  hideOnReducedMotion = false,
}: HeaderBubbleProps) {
  const edge =
    align === "right" ? "sm:right-0 sm:left-auto" : "sm:left-0 sm:right-auto"
  const arrowEdge = align === "right" ? "right-3.5" : "left-3.5"
  return (
    <div
      aria-hidden="true"
      data-testid={testId}
      data-visible={visible ? "true" : "false"}
      className={`pointer-events-none fixed right-3 ${phoneTop} z-20 w-max max-w-[min(16rem,calc(100vw-1.5rem))] origin-top transition-all duration-300 ease-out sm:absolute sm:top-full sm:mt-3 sm:max-w-48 md:max-w-64 ${edge} ${
        hideOnReducedMotion ? "motion-reduce:hidden" : ""
      } ${visible ? "translate-y-0 opacity-100" : "-translate-y-1 opacity-0"}`}
    >
      <div className="relative rounded-md bg-foreground px-3 py-1.5 text-xs font-medium text-background shadow-md">
        <span
          className={`absolute -top-1 hidden size-2 rotate-45 bg-foreground sm:block ${arrowEdge}`}
        />
        <span className="block truncate">{text}</span>
      </div>
    </div>
  )
}
