import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  type LucideIcon,
  Nfc,
  Pause,
  Play,
  ScanLine,
  Search,
  Users,
  WifiOff,
} from "lucide-react"
import { QRCodeSVG } from "qrcode.react"
import { type CSSProperties, useCallback, useEffect, useState } from "react"

import { AboutButton } from "@/components/Common/AboutButton"
import { AuthRecordsList } from "@/components/Common/AuthRecordsList"
import { cn } from "@/lib/utils"
import "./auth-showcase.css"

const SLIDE_MS = 7000
const LOGO = "/assets/images/CCS-SC_Logo_Maroon.webp"
const EMBLEM = "/assets/images/CCS-SC_Logo_White.webp"

/* Everything shown below is made up for illustration. No real student. */

/** The three ways to check in, drawn as cards and stacked. Clicking any card brings the next
 * one (or the one clicked) to the front, and after the last one it starts again. */
const METHODS = [
  {
    id: "nfc",
    name: "NFC card",
    text: "Tap the student's card on the back of the phone.",
  },
  {
    id: "qr",
    name: "QR code",
    text: "Point the camera at the code on the student's phone.",
  },
  {
    id: "search",
    name: "Name search",
    text: "No card? Search by name or student number.",
  },
] as const

function MethodArt({ id }: { id: (typeof METHODS)[number]["id"] }) {
  if (id === "qr") {
    return (
      <QRCodeSVG
        value="SAMPLE-0001"
        size={112}
        marginSize={0}
        fgColor="oklch(0.27 0.08 25.8)"
        bgColor="transparent"
        aria-hidden="true"
      />
    )
  }
  if (id === "nfc") {
    return (
      <span className="grid size-28 place-items-center rounded-full bg-[oklch(0.94_0.03_25.8)] text-[oklch(0.34_0.1_25.8)]">
        <Nfc aria-hidden="true" className="size-14" />
      </span>
    )
  }
  return (
    <div className="w-full max-w-[13rem] text-left">
      <div className="flex items-center gap-2 rounded-lg border border-[oklch(0.86_0.02_25.8)] px-3 py-2 text-xs text-[oklch(0.42_0.04_25.8)]">
        <Search aria-hidden="true" className="size-3.5" />
        Santos
      </div>
      <div className="mt-2 rounded-lg bg-[oklch(0.94_0.03_25.8)] px-3 py-2 text-xs font-medium text-[oklch(0.27_0.08_25.8)]">
        Maria Santos · BSIT 2-B
      </div>
    </div>
  )
}

function MethodStack() {
  const [front, setFront] = useState(0)
  const n = METHODS.length
  return (
    <div className="showcase-stack">
      {METHODS.map((m, i) => {
        const depth = (i - front + n) % n
        return (
          <button
            key={m.id}
            type="button"
            data-testid={`showcase-doc-${m.id}`}
            tabIndex={depth === 0 ? 0 : -1}
            aria-label={
              depth === 0
                ? `Show the next way to check in (now showing ${m.name})`
                : `Show ${m.name}`
            }
            onClick={() => setFront(depth === 0 ? (front + 1) % n : i)}
            className="showcase-doc"
            style={{ "--d": depth, zIndex: n - depth } as CSSProperties}
          >
            <span className="showcase-card-band">
              <ScanLine aria-hidden="true" className="size-4" />
              {m.name}
            </span>
            <span className="showcase-card-body">
              <MethodArt id={m.id} />
              <p>{m.text}</p>
            </span>
          </button>
        )
      })}
      <p aria-live="polite" className="showcase-doc-hint">
        {front + 1} / {n} · {METHODS[front].name}
        <span className="block text-white/55">
          Click a card to see the next one
        </span>
      </p>
    </div>
  )
}

const ABOUT_ITEMS: {
  id: string
  icon: LucideIcon
  title: string
  text: string
}[] = [
  {
    id: "events",
    icon: CalendarDays,
    title: "Events",
    text: "See who attended each session.",
  },
  {
    id: "scanning",
    icon: ScanLine,
    title: "NFC, QR and manual",
    text: "Tap a card, scan a code or search by name.",
  },
  {
    id: "offline",
    icon: WifiOff,
    title: "Works offline",
    text: "Scans wait on the phone until the signal returns.",
  },
  {
    id: "sections",
    icon: Users,
    title: "Sections and rosters",
    text: "Class representatives keep their lists current.",
  },
]

/** What the system does, in four short cards. */
function AboutCards() {
  return (
    <div className="showcase-about">
      {ABOUT_ITEMS.map(({ id, icon: Icon, title, text }, i) => (
        <div
          key={id}
          className="showcase-about-card"
          style={{ "--i": i } as CSSProperties}
        >
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-white/15">
            <Icon aria-hidden="true" className="size-5" />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-semibold">{title}</p>
            <p className="showcase-about-text mt-0.5 text-xs leading-snug text-white/70">
              {text}
            </p>
          </div>
        </div>
      ))}
    </div>
  )
}

export function AuthShowcase() {
  const [index, setIndex] = useState(0)
  const [paused, setPaused] = useState(false)
  const [hovering, setHovering] = useState(false)
  const [focused, setFocused] = useState(false)
  const reduceMotion =
    typeof window !== "undefined" &&
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches

  const slides = [
    {
      id: "hall",
      title: "Every event recorded.",
      title2: "Every attendee counted.",
      text: "Check students in by NFC card, QR code or name search, even when the signal drops.",
      caption: "CCS Student Council",
      art: null,
    },
    {
      id: "about",
      title: "Event Attendance Tracker",
      text: "Attendance for College of Computer Studies Student Council events, from the first tap to the exported list.",
      caption: "About the system",
      art: <AboutCards />,
    },
    {
      id: "documents",
      title: "Three ways to check in.",
      text: "A card, a code or a name: whatever the student has on hand, the attendance is recorded.",
      caption: "Ways to check in",
      art: <MethodStack />,
    },
    {
      id: "records",
      title: "See who is here.",
      text: "Every check-in is listed with its time and how it was taken.",
      caption: "Attendance (sample data)",
      art: <AuthRecordsList />,
    },
  ]
  const count = slides.length

  const go = useCallback(
    (to: number) => setIndex(((to % count) + count) % count),
    [count],
  )

  useEffect(() => {
    if (paused || hovering || focused || reduceMotion) return
    const id = window.setTimeout(() => go(index + 1), SLIDE_MS)
    return () => window.clearTimeout(id)
  }, [index, paused, hovering, focused, reduceMotion, go])

  const current = slides[index]

  return (
    <aside
      aria-label="Event Attendance Tracker highlights"
      className="showcase relative hidden overflow-hidden text-white lg:block"
      onMouseEnter={() => setHovering(true)}
      onMouseLeave={() => setHovering(false)}
      onFocus={() => setFocused(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null))
          setFocused(false)
      }}
    >
      {slides.map((s, i) => (
        <div
          key={s.id}
          aria-hidden={i !== index}
          data-slide={s.id}
          className={cn("showcase-slide", i === index && "is-active")}
        >
          {/* The council emblem sits behind every slide (sharp on the opening one, softened on the
              others), where BMIRMS shows the hall photo. Pure decoration. */}
          <img
            src={EMBLEM}
            alt=""
            draggable={false}
            className={cn(
              "showcase-emblem",
              s.id !== "hall" && "showcase-emblem-dim",
            )}
          />
          <div className="showcase-shade" />
          {s.art ? <div className="showcase-art">{s.art}</div> : null}
          <div
            className={cn(
              "showcase-copy",
              s.id === "hall" && "showcase-copy-wide",
            )}
          >
            <h2
              className={cn(
                "showcase-title",
                s.id === "about" && "showcase-title-long",
                s.id === "hall" && "showcase-title-caps",
              )}
            >
              {s.title}
              {s.title2 ? <span className="block">{s.title2}</span> : null}
            </h2>
            <p className="showcase-text">{s.text}</p>
          </div>
        </div>
      ))}

      {/* Header: logo and council name. */}
      <div className="showcase-head">
        <img
          src={LOGO}
          alt=""
          data-auth-seal=""
          className="size-[4.5rem] rounded-full bg-white/95 object-contain p-2 shadow-lg"
        />
        <div className="leading-tight">
          <p className="text-xs tracking-wide text-white/80 uppercase">
            Laguna State Polytechnic University
          </p>
          <p className="text-base font-bold tracking-wide uppercase">
            CCS Student Council
          </p>
          <p className="text-xs tracking-wide text-white/80 uppercase">
            College of Computer Studies
          </p>
        </div>
      </div>

      {/* Bottom centre: the About button, and just under it the caption, slide dashes and buttons. */}
      <div className="showcase-foot">
        <AboutButton className="showcase-about-btn" />
        <div className="showcase-bar">
          <p aria-live="polite" className="text-xs text-white/90">
            {current.caption}
          </p>
          <div className="flex items-center gap-1.5">
            {slides.map((s, i) => (
              <button
                key={s.id}
                type="button"
                aria-label={`Go to slide ${i + 1}`}
                aria-current={i === index}
                onClick={() => go(i)}
                className="group flex h-6 w-6 items-center justify-center focus-visible:outline-none"
              >
                <span
                  className={cn(
                    "h-[3px] rounded-full bg-white/35 transition-all duration-300 group-hover:bg-white/60 group-focus-visible:ring-2 group-focus-visible:ring-white",
                    i === index ? "w-7 bg-white" : "w-4",
                  )}
                />
              </button>
            ))}
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              aria-label="Previous slide"
              onClick={() => go(index - 1)}
              className="showcase-round"
            >
              <ChevronLeft aria-hidden="true" className="size-4" />
            </button>
            <button
              type="button"
              aria-label={paused ? "Play slideshow" : "Pause slideshow"}
              onClick={() => setPaused((p) => !p)}
              className="showcase-round"
            >
              {paused ? (
                <Play aria-hidden="true" className="size-3.5" />
              ) : (
                <Pause aria-hidden="true" className="size-3.5" />
              )}
            </button>
            <button
              type="button"
              aria-label="Next slide"
              onClick={() => go(index + 1)}
              className="showcase-round"
            >
              <ChevronRight aria-hidden="true" className="size-4" />
            </button>
          </div>
        </div>
      </div>
    </aside>
  )
}
