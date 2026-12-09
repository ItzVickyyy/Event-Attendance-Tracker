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
  /**
   * `left`: beside the button, on its left. `below-center`: under the button,
   * centred on it.
   */
  placement: "left" | "below-center"
  /** Phone only: the bubble sits under the top bar, so each one needs its own row. */
  phoneTop: string
  /** True for the looping bubble: it is not drawn at all for "reduce motion". */
  hideOnReducedMotion?: boolean
  /** Not drawn below `sm` (phones); from `sm` it shows as usual. */
  hideOnPhone?: boolean
}

/**
 * A small dark bubble by a top bar button, like the BMIRMS one. The parent
 * must be `relative`. On phones it is fixed under the bar instead.
 */
export function HeaderBubble({
  text,
  visible,
  testId,
  placement,
  phoneTop,
  hideOnReducedMotion = false,
  hideOnPhone = false,
}: HeaderBubbleProps) {
  const isLeft = placement === "left"
  // The outer box only positions; the inner one animates, so the two
  // translations never fight.
  const position = isLeft
    ? "sm:absolute sm:right-full sm:top-1/2 sm:mr-3 sm:-translate-y-1/2"
    : "sm:absolute sm:left-1/2 sm:top-full sm:mt-3 sm:-translate-x-1/2"
  const hidden = isLeft ? "translate-x-1 opacity-0" : "-translate-y-1 opacity-0"
  return (
    <div
      aria-hidden="true"
      data-testid={testId}
      data-visible={visible ? "true" : "false"}
      data-placement={placement}
      className={`pointer-events-none fixed right-3 ${phoneTop} z-20 w-max max-w-[min(16rem,calc(100vw-1.5rem))] sm:right-auto sm:max-w-48 md:max-w-64 ${position} ${
        hideOnReducedMotion ? "motion-reduce:hidden" : ""
      } ${hideOnPhone ? "hidden sm:block" : ""}`}
    >
      <div
        className={`transition-all duration-300 ease-out ${
          visible ? "translate-x-0 translate-y-0 opacity-100" : hidden
        }`}
      >
        <div className="relative rounded-md bg-foreground px-3 py-1.5 text-xs font-medium text-background shadow-md">
          <span
            className={`absolute hidden size-2 rotate-45 bg-foreground sm:block ${
              isLeft
                ? "-right-1 top-1/2 -translate-y-1/2"
                : "-top-1 left-1/2 -translate-x-1/2"
            }`}
          />
          <span className="block truncate">{text}</span>
        </div>
      </div>
    </div>
  )
}
