import { ChevronDown } from "lucide-react"
import { useEffect, useRef, useState } from "react"

import { cn } from "@/lib/utils"
import { SAMPLE_ATTENDEES } from "./auth-records-sample"

/* Drawn portraits (not photos of anyone), colours picked by row so each card differs. */
const LOOKS = [
  {
    skin: "oklch(0.72 0.07 60)",
    hair: "oklch(0.2 0.01 60)",
    shirt: "oklch(0.55 0.12 20)",
  },
  {
    skin: "oklch(0.66 0.07 55)",
    hair: "oklch(0.25 0 0)",
    shirt: "oklch(0.45 0.09 250)",
  },
  {
    skin: "oklch(0.76 0.06 65)",
    hair: "oklch(0.18 0.01 60)",
    shirt: "oklch(0.6 0.1 150)",
  },
  {
    skin: "oklch(0.62 0.07 52)",
    hair: "oklch(0.22 0 0)",
    shirt: "oklch(0.4 0.02 250)",
  },
  {
    skin: "oklch(0.7 0.06 62)",
    hair: "oklch(0.55 0 0)",
    shirt: "oklch(0.58 0.12 330)",
  },
  {
    skin: "oklch(0.68 0.07 58)",
    hair: "oklch(0.2 0 0)",
    shirt: "oklch(0.5 0.1 200)",
  },
] as const

function Avatar({ look }: { look: (typeof LOOKS)[number] }) {
  return (
    <svg viewBox="0 0 64 64" aria-hidden="true" className="size-full">
      <rect width="64" height="64" fill="oklch(0.92 0.02 250)" />
      <path d="M8 64c2-14 12-20 24-20s22 6 24 20z" fill={look.shirt} />
      <rect x="27" y="36" width="10" height="11" rx="4" fill={look.skin} />
      <ellipse cx="32" cy="27" rx="12" ry="14" fill={look.skin} />
      <path
        d="M19 26c-1-12 7-17 14-17 8 0 14 5 12 17-2-6-6-9-13-9s-11 3-13 9z"
        fill={look.hair}
      />
    </svg>
  )
}

const SPEED = 28 // pixels per second

/* One copy of the list is exactly the distance from the first card to the first card of the
   second copy (cards, gaps and any open details), so jumping by it is invisible. */
function wrap(el: HTMLElement) {
  const n = SAMPLE_ATTENDEES.length
  const period =
    (el.children[n] as HTMLElement).offsetTop -
    (el.children[0] as HTMLElement).offsetTop
  if (period <= 0) return
  const start = (el.children[0] as HTMLElement).offsetTop
  if (el.scrollTop >= start + period) el.scrollTop -= period
  else if (el.scrollTop < start) el.scrollTop += period
}

/** The sign-in page's Attendance slide: sample check-in cards that scroll by themselves, round
 * and round. Hover (or focus, or an open card) pauses it; the wheel and keys scroll by hand.
 * Click a card to open its details, click again to close. The list is drawn twice so the
 * loop has no join; the second copy is hidden from screen readers and the Tab key. */
export function AuthRecordsList() {
  const [open, setOpen] = useState<number | null>(null)
  const [hover, setHover] = useState(false)
  const [focus, setFocus] = useState(false)
  const box = useRef<HTMLUListElement>(null)
  const still = hover || focus || open !== null

  useEffect(() => {
    const el = box.current
    if (
      !el ||
      still ||
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
    )
      return
    let frame = 0
    let last = performance.now()
    let carry = 0
    const tick = (now: number) => {
      carry += ((now - last) / 1000) * SPEED
      last = now
      const whole = Math.floor(carry)
      if (whole >= 1) {
        el.scrollTop += whole
        carry -= whole
        wrap(el)
      }
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [still])

  return (
    <section
      data-testid="showcase-records"
      aria-label="Sample check-ins"
      className="showcase-records"
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      onFocus={() => setFocus(true)}
      onBlur={() => setFocus(false)}
    >
      <ul
        ref={box}
        onScroll={(event) => wrap(event.currentTarget)}
        // biome-ignore lint/a11y/noNoninteractiveTabindex: a scrollable list must be reachable by keyboard
        tabIndex={0}
        aria-label="Sample check-in cards"
        className="showcase-records-scroll"
      >
        {[0, 1].map((copy) =>
          SAMPLE_ATTENDEES.map((r, i) => {
            const isOpen = open === r.id
            const first = copy === 0
            return (
              <li
                key={`${copy}-${r.id}`}
                className="showcase-record"
                data-open={isOpen}
                aria-hidden={first ? undefined : true}
              >
                <button
                  type="button"
                  data-testid={first ? `showcase-record-${r.id}` : undefined}
                  tabIndex={first ? undefined : -1}
                  aria-expanded={isOpen}
                  onClick={() => setOpen(isOpen ? null : r.id)}
                  className="showcase-record-btn"
                >
                  <span className="size-11 shrink-0 overflow-hidden rounded-full ring-2 ring-white/40">
                    <Avatar look={LOOKS[i % LOOKS.length]} />
                  </span>
                  <span className="min-w-0 flex-1 text-left leading-tight">
                    <span className="block truncate text-[0.8rem] font-semibold">
                      {r.first} {r.last}
                    </span>
                    <span className="block text-[0.7rem] text-white/65">
                      {r.section} · Checked in {r.timeIn}
                    </span>
                  </span>
                  <ChevronDown
                    aria-hidden="true"
                    className={cn(
                      "size-4 shrink-0 text-white/70 transition-transform",
                      isOpen && "rotate-180",
                    )}
                  />
                </button>
                {isOpen ? (
                  <dl className="showcase-record-more">
                    {[
                      ["Student number", r.studentNumber],
                      ["Event", r.event],
                      ["Program", r.program],
                      ["Section", r.section],
                      ["Time in", r.timeIn],
                      ["Checked in by", r.method],
                    ].map(([term, value]) => (
                      <div key={term}>
                        <dt className="text-[0.62rem] tracking-wide text-white/55 uppercase">
                          {term}
                        </dt>
                        <dd className="text-xs font-medium">{value}</dd>
                      </div>
                    ))}
                  </dl>
                ) : null}
              </li>
            )
          }),
        )}
      </ul>
      <p className="showcase-records-note">
        Sample check-ins for illustration only
      </p>
    </section>
  )
}
