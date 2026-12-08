import { AuditLogsPanel } from "@/components/Developer/AuditLogsPanel"

export function AuditLogsPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
          Audit Logs
        </h1>
      </div>
      <AuditLogsPanel showHeading={false} />
    </div>
  )
}
