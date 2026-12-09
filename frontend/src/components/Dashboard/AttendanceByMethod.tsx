import { Nfc } from "lucide-react"
import { useState } from "react"

import { Skeleton } from "@/components/ui/skeleton"
import { type ActiveKey, CardTitle, Donut, Legend, type Segment } from "./Donut"
import { useDashboardAttendance } from "./useDashboardAttendance"

// "By method" card, laid out like the BMIRMS gender ring: how the loaded
// attendance records were taken (NFC card, QR code, manual search).

const methods: { value: string; label: string; tone: Segment["tone"] }[] = [
  { value: "nfc", label: "NFC card", tone: "blue" },
  { value: "qr", label: "QR code", tone: "green" },
  { value: "manual", label: "Manual search", tone: "amber" },
]

export function AttendanceByMethod() {
  const query = useDashboardAttendance()
  const [active, setActive] = useState<ActiveKey>(null)
  const records = query.data?.data
  const ready = records !== undefined
  const segments: Segment[] = methods.map((item) => ({
    key: item.value,
    label: item.label,
    tone: item.tone,
    value: (records ?? []).filter((row) => row.scan_method === item.value)
      .length,
  }))
  const total = segments.reduce((sum, item) => sum + item.value, 0)

  return (
    <article className="card-hover flex min-w-0 flex-col rounded-xl border bg-card p-4 shadow-sm sm:p-5">
      <CardTitle
        icon={Nfc}
        description="How records in the selected academic year were taken."
      >
        Attendance by Method
      </CardTitle>
      <div className="@container mt-3 flex flex-1 flex-col justify-center">
        {query.isError ? (
          <p className="text-sm text-muted-foreground">
            Unable to load attendance records.
          </p>
        ) : !ready ? (
          <Skeleton
            className="mx-auto size-36 rounded-full @[24rem]:size-56 @[30rem]:size-80"
            aria-hidden="true"
          />
        ) : total === 0 ? (
          <p className="text-center text-sm text-muted-foreground">
            No attendance records yet.
          </p>
        ) : (
          <div className="flex items-center justify-center gap-4 @[30rem]:gap-8">
            <Donut
              segments={segments}
              total={total}
              totalLabel="Records"
              sizeClass="size-36 @[24rem]:size-56 @[30rem]:size-80"
              active={active}
              onActive={setActive}
            />
            <Legend segments={segments} active={active} onActive={setActive} />
          </div>
        )}
      </div>
    </article>
  )
}
