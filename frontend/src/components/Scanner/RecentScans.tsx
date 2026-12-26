import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import type { QueuedScanRecord, RosterRecord } from "@/data"
import { findByCredential } from "@/data/scanResult"

const METHOD = { nfc: "NFC", qr: "QR", manual: "Manual" } as const

function state(record: QueuedScanRecord): { label: string; tone: string } {
  if (record.synced && record.sync_status === "DUPLICATE")
    return {
      label: "Already recorded",
      tone: "border-blue-500 bg-blue-500/10",
    }
  if (record.synced)
    return { label: "Saved", tone: "border-green-600 bg-green-500/10" }
  if (record.sync_status === "REJECTED")
    return { label: "Not saved", tone: "border-destructive bg-destructive/10" }
  return { label: "Waiting to sync", tone: "border-amber-500 bg-amber-500/10" }
}

export function RecentScans({
  scans,
  roster,
  className,
}: {
  scans: QueuedScanRecord[]
  roster: RosterRecord | null
  className?: string
}) {
  if (scans.length === 0) return null
  const nameOf = (scan: QueuedScanRecord) => {
    if (scan.attendee_id)
      return roster?.entries.find(
        (entry) => entry.attendee_id === scan.attendee_id,
      )?.person_name
    if (scan.scan_method === "manual") return undefined
    return findByCredential(roster, scan.credential_value, scan.scan_method)
      ?.person_name
  }
  return (
    <Card className={className} data-testid="recent-scans">
      <CardHeader>
        <CardTitle className="flex items-center justify-between gap-2">
          Recent scans
          <span className="text-sm font-normal text-muted-foreground">
            {scans.filter((scan) => scan.synced).length} saved ·{" "}
            {scans.filter((scan) => !scan.synced).length} waiting
          </span>
        </CardTitle>
      </CardHeader>
      <CardContent>
        <ul className="space-y-2">
          {scans.slice(0, 5).map((scan) => {
            const { label, tone } = state(scan)
            return (
              <li
                key={scan.id}
                className={`flex items-center justify-between gap-3 rounded-md border-l-4 px-3 py-2 ${tone}`}
              >
                <div className="min-w-0">
                  <div className="truncate font-semibold">
                    {nameOf(scan) ?? "Attendee"}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {METHOD[scan.scan_method]} · {label}
                  </div>
                </div>
                <div className="shrink-0 text-lg font-semibold tabular-nums">
                  {new Date(scan.created_at).toLocaleTimeString([], {
                    hour: "numeric",
                    minute: "2-digit",
                  })}
                </div>
              </li>
            )
          })}
        </ul>
      </CardContent>
    </Card>
  )
}
