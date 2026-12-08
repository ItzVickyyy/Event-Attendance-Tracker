/**
 * The sign-in animation: the council seal from the top left of the sign-in panel moves to the
 * middle of the screen, grows until it covers everything, and then fades away on the app.
 *
 * It is drawn on a copy of the seal appended to <body>, outside the page, so it survives the
 * change of route from /login to the dashboard (the sign-in page, and the real seal with it,
 * is removed by then). Style rules are in `components/Common/auth-showcase.css`.
 *
 * Rules this file keeps:
 * - No animation (and so no delay) when the person asked for reduced motion, when the seal is
 *   not on screen (the panel is hidden on a phone) or the tab is in the background.
 * - The screen is never left covered: every wait has a time limit, `finish` can be called more
 *   than once, and a last timer removes the cover whatever else happens.
 */

const MOVE_MS = 600 // seal travels to the middle
const GROW_MS = 900 // seal grows until it covers the screen
const FADE_MS = 450 // cover fades away on the app
const WAIT_FOR_APP_MS = 3000 // longest we hold the cover while the app loads
const HARD_LIMIT_MS = 7000 // the cover is removed after this no matter what

const SEAL_SELECTOR = "[data-auth-seal]"

export interface SealReveal {
  /** Resolves when the seal covers the whole screen (also if something went wrong). */
  covered: Promise<void>
  /** Fades the cover away and removes it. Safe to call again. */
  finish: () => void
}

const wait = (ms: number) =>
  new Promise<void>((resolve) => window.setTimeout(resolve, ms))

/** Waits for `work`, but never longer than `ms`, and never fails. */
const upTo = (work: Promise<unknown>, ms: number) =>
  Promise.race([work.catch(() => undefined), wait(ms)]).then(() => undefined)

/** How long the cover is held while the app opens underneath it. */
export const holdWhileOpening = (work: Promise<unknown>) =>
  upTo(work, WAIT_FOR_APP_MS)

/**
 * Starts the animation, or returns null when it must not play (the caller then goes straight
 * to the app, with no delay).
 */
export function startSealReveal(): SealReveal | null {
  if (typeof document === "undefined" || document.hidden) return null
  if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches)
    return null
  const seal = document.querySelector<HTMLImageElement>(SEAL_SELECTOR)
  if (!seal || typeof seal.animate !== "function") return null
  const cover = document.createElement("div")

  try {
    const rect = seal.getBoundingClientRect()
    const width = document.documentElement.clientWidth
    const height = window.innerHeight
    const onScreen =
      rect.width > 0 &&
      rect.height > 0 &&
      rect.right > 0 &&
      rect.bottom > 0 &&
      rect.left < width &&
      rect.top < height
    if (!onScreen || getComputedStyle(seal).visibility === "hidden") return null

    cover.className = "seal-reveal"
    cover.setAttribute("aria-hidden", "true")
    cover.dataset.testid = "seal-reveal"

    const disc = document.createElement("div")
    disc.className = "seal-reveal-disc"
    Object.assign(disc.style, {
      left: `${rect.left}px`,
      top: `${rect.top}px`,
      width: `${rect.width}px`,
      height: `${rect.height}px`,
    })
    const image = document.createElement("img")
    image.src = seal.currentSrc || seal.src
    image.alt = ""
    // Over the logo; fades in while the seal grows so the screen ends in the app's own background
    // (light or dark) and the logo never has to be drawn at full-screen size.
    const fill = document.createElement("div")
    fill.className = "seal-reveal-fill"
    disc.append(image, fill)
    cover.append(disc)
    document.body.append(cover)
    seal.style.visibility = "hidden"

    let removed = false
    const timers: number[] = []
    const cleanup = () => {
      if (removed) return
      removed = true
      for (const id of timers) window.clearTimeout(id)
      cover.remove()
      seal.style.visibility = "" // still on the sign-in page if something failed
    }
    timers.push(window.setTimeout(cleanup, HARD_LIMIT_MS))

    // Scale that makes a circle of the seal's size at least as wide as the screen's diagonal.
    const scale = (Math.hypot(width, height) / rect.width) * 1.05
    const dx = width / 2 - (rect.left + rect.width / 2)
    const dy = height / 2 - (rect.top + rect.height / 2)
    const total = MOVE_MS + GROW_MS
    const at = (offset: number, transform: string, easing: string) => ({
      offset,
      transform,
      easing,
    })
    const there = `translate(${dx}px, ${dy}px)`
    const run = disc.animate(
      [
        at(0, "translate(0, 0) scale(1)", "cubic-bezier(0.45, 0, 0.2, 1)"),
        at(
          MOVE_MS / total,
          `${there} scale(1)`,
          "cubic-bezier(0.55, 0, 0.9, 0.5)",
        ),
        at(1, `${there} scale(${scale})`, "linear"),
      ],
      { duration: total, fill: "forwards" },
    )
    fill.animate(
      [{ opacity: 0 }, { opacity: 0, offset: 0.6 }, { opacity: 1 }],
      {
        duration: total,
        fill: "forwards",
      },
    )

    return {
      covered: upTo(run.finished, total + 500),
      finish: () => {
        if (removed) return
        cover.style.pointerEvents = "none"
        const fade = cover.animate([{ opacity: 1 }, { opacity: 0 }], {
          duration: FADE_MS,
          easing: "ease-out",
          fill: "forwards",
        })
        void upTo(fade.finished, FADE_MS + 200).then(cleanup)
        timers.push(window.setTimeout(cleanup, FADE_MS + 400))
      },
    }
  } catch {
    // Never let a drawing problem get in the way of signing in: undo whatever was drawn.
    cover.remove()
    seal.style.visibility = ""
    return null
  }
}
