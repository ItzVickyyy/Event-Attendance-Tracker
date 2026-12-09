import { QRCodeCanvas } from "qrcode.react"
import type { RefObject } from "react"
import { toast } from "sonner"

/** A student's QR code, drawn in the browser. The value never leaves it. */
export function StudentQrCode({
  value,
  canvasRef,
}: {
  value: string
  canvasRef: RefObject<HTMLCanvasElement | null>
}) {
  return (
    <QRCodeCanvas
      ref={canvasRef}
      value={value}
      size={480}
      level="M"
      includeMargin
      role="img"
      aria-label="Student QR Code"
      className="block"
      style={{ height: "18rem", width: "18rem" }}
    />
  )
}

/** Saves the QR code on screen as a PNG file named `filename`. */
export function saveQrPng(
  canvas: HTMLCanvasElement | null,
  filename: string,
  save: (blob: Blob, filename: string) => void,
) {
  if (!canvas) {
    toast.error("Unable to download the QR code. Please try again.")
    return
  }
  canvas.toBlob((blob) => {
    if (!blob) {
      toast.error("Unable to download the QR code. Please try again.")
      return
    }
    save(blob, filename)
  }, "image/png")
}
