import type { Html5Qrcode } from "html5-qrcode"
import { Camera, ScanLine, Wifi } from "lucide-react"
import { useEffect, useRef, useState } from "react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { extractNfcCredential } from "@/lib/nfcCredential"
import { unlockScanSound } from "@/lib/scanSound"

const CAMERA_KEY = "eat.scanner.camera"
// A card or code still in front of the phone counts once.
const HELD_MILLIS = 3000
const OVERLAY_MILLIS = 2000

export type ScanOverlay = {
  className: string
  label: string
  title: string
  detail?: string
}

type NfcState = "off" | "ready" | "blocked" | "unsupported"

const NFC_TEXT: Record<NfcState, string> = {
  off: "NFC off. Press Start scanning.",
  ready: "NFC ready",
  blocked: "NFC is blocked. Allow it in the browser settings.",
  unsupported:
    "Web NFC is not supported in this browser. Use QR scanning or manual search instead.",
}

function cameraSaved(): boolean {
  try {
    return localStorage.getItem(CAMERA_KEY) !== "off"
  } catch {
    return true
  }
}

export function ScannerCard({
  eventId,
  hasSession,
  overlay,
  onCode,
  onCameraUnavailable,
  className,
}: {
  eventId?: string
  hasSession: boolean
  /** Shown over the camera for a moment each time it changes. */
  overlay: ScanOverlay | null
  onCode: (value: string, method: "nfc" | "qr") => Promise<void>
  /** The camera cannot start and NFC is not reading either. */
  onCameraUnavailable: () => void
  className?: string
}) {
  const nfcSupported = "NDEFReader" in window
  const [on, setOn] = useState(false)
  const [camera, setCamera] = useState(cameraSaved)
  const [cameraError, setCameraError] = useState<string | null>(null)
  const [nfc, setNfc] = useState<NfcState>(nfcSupported ? "off" : "unsupported")
  const [code, setCode] = useState("")
  const [visible, setVisible] = useState(
    () => document.visibilityState === "visible",
  )
  const [shown, setShown] = useState<ScanOverlay | null>(null)

  // The readers stay attached for a long time, so they call the newest handlers.
  const handlers = useRef({ onCode, onCameraUnavailable })
  handlers.current = { onCode, onCameraUnavailable }
  const seen = useRef(new Map<string, number>())
  const work = useRef(Promise.resolve())
  const cameraWork = useRef(Promise.resolve())
  const card = useRef<HTMLDivElement>(null)
  const nfcReady = useRef(false)
  nfcReady.current = nfc === "ready"

  const read = useRef((value: string, method: "nfc" | "qr") => {
    const key = value.toUpperCase()
    const last = seen.current.get(key) ?? 0
    seen.current.set(key, Date.now())
    if (Date.now() - last < HELD_MILLIS) return
    // One at a time, so two quick reads cannot both count as a Time-In.
    work.current = work.current
      .then(() => handlers.current.onCode(value, method))
      .catch(() => {})
  })

  useEffect(() => {
    const update = () => setVisible(document.visibilityState === "visible")
    document.addEventListener("visibilitychange", update)
    return () => document.removeEventListener("visibilitychange", update)
  }, [])

  // Another event: stop, so nothing is recorded there by surprise.
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs when the event changes
  useEffect(() => setOn(false), [eventId])

  useEffect(() => {
    if (!overlay) return
    setShown(overlay)
    const timer = window.setTimeout(() => setShown(null), OVERLAY_MILLIS)
    return () => window.clearTimeout(timer)
  }, [overlay])

  // Keep the screen awake while scanning. The browser drops the lock when the
  // page is hidden, so ask again on return.
  useEffect(() => {
    if (!on || !visible || !("wakeLock" in navigator)) return
    let cancelled = false
    let lock: WakeLockSentinel | null = null
    navigator.wakeLock
      .request("screen")
      .then((taken) => {
        if (cancelled) void taken.release()
        else lock = taken
      })
      .catch(() => {})
    return () => {
      cancelled = true
      void lock?.release()
    }
  }, [on, visible])

  useEffect(() => {
    if (!on || !nfcSupported) return
    const stop = new AbortController()
    void (async () => {
      try {
        const reader = new (window as any).NDEFReader()
        await reader.scan({ signal: stop.signal })
        if (stop.signal.aborted) return
        reader.addEventListener(
          "reading",
          (event: any) => {
            const value = extractNfcCredential(event)
            if (!value) {
              toast.error(
                "No credential found. Ensure the tag contains an NDEF text record or exposes a serial number.",
              )
              return
            }
            setCode(value)
            read.current(value, "nfc")
          },
          { signal: stop.signal },
        )
        setNfc("ready")
      } catch (error) {
        if (stop.signal.aborted) return
        setNfc("blocked")
        toast.error(
          error instanceof Error && error.name !== "NotAllowedError"
            ? `NFC error: ${error.message}`
            : "NFC permission denied. Please allow NFC access in browser settings.",
        )
      }
    })()
    return () => {
      stop.abort()
      setNfc("off")
    }
  }, [on, nfcSupported])

  useEffect(() => {
    if (!on || !camera || !visible) return
    let cancelled = false
    let reader: Html5Qrcode | undefined
    setCameraError(null)
    const started = cameraWork.current.then(async () => {
      if (cancelled) return
      try {
        const { Html5Qrcode } = await import("html5-qrcode")
        const next = new Html5Qrcode("qr-reader")
        await next.start(
          { facingMode: "environment" },
          { fps: 10, qrbox: { width: 250, height: 250 } },
          (value) => read.current(value, "qr"),
          () => {},
        )
        reader = next
      } catch (error) {
        if (cancelled) return
        setCameraError(
          /NotAllowed|permission/i.test(String(error))
            ? "Camera is blocked. Allow it in the browser settings, or search by name."
            : "Camera could not start. Search by name instead.",
        )
        if (!nfcReady.current) handlers.current.onCameraUnavailable()
      }
    })
    cameraWork.current = started
    return () => {
      cancelled = true
      cameraWork.current = started
        .then(async () => {
          await reader?.stop()
          reader?.clear()
        })
        .catch(() => {})
    }
  }, [on, camera, visible])

  const start = () => {
    if (!hasSession) {
      toast.error("Activate an attendance session before scanning")
      return
    }
    unlockScanSound()
    seen.current.clear()
    setOn(true)
    // On a phone, bring the camera to the top of the screen.
    if (window.matchMedia("(max-width: 1023px)").matches)
      card.current?.scrollIntoView({ behavior: "smooth", block: "start" })
  }

  return (
    <Card ref={card} className={`scroll-mt-20 ${className ?? ""}`}>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <ScanLine className="h-5 w-5" />
          Scanner
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {on ? (
          <Button
            variant="outline"
            className="h-12 w-full text-base"
            onClick={() => setOn(false)}
          >
            Stop scanning
          </Button>
        ) : (
          <Button
            className="h-12 w-full text-base"
            onClick={start}
            disabled={!eventId}
            title={eventId ? undefined : "Pick an event first"}
          >
            Start scanning
          </Button>
        )}

        <div
          className="flex items-center gap-2 text-sm text-muted-foreground"
          role="status"
        >
          <Wifi
            className={`h-4 w-4 shrink-0 ${nfc === "ready" ? "text-green-600" : ""}`}
          />
          <span
            className={nfc === "ready" ? "font-semibold text-green-600" : ""}
          >
            {NFC_TEXT[nfc]}
          </span>
        </div>

        <div className="relative overflow-hidden rounded-lg">
          <div id="qr-reader" />
          {shown && (
            <div
              className={`z-10 flex flex-col items-center justify-center rounded-lg p-4 text-center text-white ${on && camera ? "absolute inset-0" : ""} ${shown.className}`}
              data-testid="scan-overlay"
              aria-hidden="true"
            >
              <div className="text-sm font-semibold">{shown.label}</div>
              <div className="text-2xl font-bold">{shown.title}</div>
              {shown.detail && <div className="text-sm">{shown.detail}</div>}
            </div>
          )}
        </div>
        {on && camera && cameraError && (
          <p className="text-sm text-destructive">{cameraError}</p>
        )}

        <div className="flex items-center gap-2">
          <Checkbox
            id="scanner-camera"
            checked={camera}
            onCheckedChange={(value) => {
              const next = value === true
              setCamera(next)
              try {
                localStorage.setItem(CAMERA_KEY, next ? "on" : "off")
              } catch {
                // Storage can be blocked; the choice lasts until the page closes.
              }
            }}
          />
          <Label htmlFor="scanner-camera" className="flex items-center gap-2">
            <Camera className="h-4 w-4" />
            Use camera for QR codes
          </Label>
        </div>

        <Input
          placeholder="Card code"
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase())}
          onKeyDown={(e) => {
            if (e.key === "Enter" && code.trim()) {
              e.preventDefault()
              // Typed by hand, so the held-card pause does not apply.
              void handlers.current.onCode(code.trim().toUpperCase(), "nfc")
            }
          }}
          disabled={!eventId}
          className="font-mono"
        />
      </CardContent>
    </Card>
  )
}
