import { useQuery } from "@tanstack/react-query"
import { ClipboardList } from "lucide-react"
import { useState } from "react"
import { DataTable } from "@/components/Common/DataTable"
import { statusTone } from "@/components/Common/statusStyles"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"

type AuditEntry = {
  id: string
  actor_user_id: string | null
  actor_name: string | null
  action: string
  resource: string
  method: string
  path: string
  request_id: string | null
  status_code: number
  outcome: "success" | "failure"
  duration_ms: number
  occurred_at: string
}

type AuditResponse = {
  data: AuditEntry[]
  count: number
  limit: number
  offset: number
}

async function fetchAuditLogs(
  action: string,
  outcome: string,
  offset: number,
  actor: string,
  resource: string,
  statusCode: string,
  requestId: string,
  startAt: string,
  endAt: string,
) {
  const token = localStorage.getItem("access_token")
  const params = new URLSearchParams({ limit: "25", offset: String(offset) })
  if (action.trim()) params.set("action", action.trim())
  if (outcome !== "all") params.set("outcome", outcome)
  if (actor.trim()) params.set("actor_user_id", actor.trim())
  if (resource.trim()) params.set("resource", resource.trim())
  if (statusCode.trim()) params.set("status_code", statusCode.trim())
  if (requestId.trim()) params.set("request_id", requestId.trim())
  if (startAt) params.set("start_at", new Date(startAt).toISOString())
  if (endAt) params.set("end_at", new Date(endAt).toISOString())
  const baseUrl = (import.meta.env.VITE_API_URL ?? "").replace(/\/$/, "")
  const response = await fetch(
    `${baseUrl}/api/v1/developer/audit-logs?${params.toString()}`,
    { headers: token ? { Authorization: `Bearer ${token}` } : {} },
  )
  if (!response.ok) {
    const body = await response.json().catch(() => null)
    const detail =
      typeof body?.detail === "string"
        ? body.detail
        : "Unable to load audit logs"
    const requestId = body?.request_id ?? response.headers.get("X-Request-ID")
    throw new Error(requestId ? `${detail} (Request ID: ${requestId})` : detail)
  }
  return (await response.json()) as AuditResponse
}

type Entry = AuditEntry
const actorName = (e: Entry) =>
  e.actor_name ?? (e.actor_user_id ? "Unavailable account" : "System")
const utcTime = (e: Entry) =>
  new Date(e.occurred_at).toLocaleString("en-GB", { timeZone: "UTC" })

export function AuditLogsPanel({
  showHeading = true,
}: {
  showHeading?: boolean
}) {
  const [actionInput, setActionInput] = useState("")
  const [actionFilter, setActionFilter] = useState("")
  const [resourceInput, setResourceInput] = useState("")
  const [resourceFilter, setResourceFilter] = useState("")
  const [actorInput, setActorInput] = useState("")
  const [actorFilter, setActorFilter] = useState("")
  const [statusInput, setStatusInput] = useState("")
  const [statusFilter, setStatusFilter] = useState("")
  const [requestIdInput, setRequestIdInput] = useState("")
  const [requestIdFilter, setRequestIdFilter] = useState("")
  const [startInput, setStartInput] = useState("")
  const [startFilter, setStartFilter] = useState("")
  const [endInput, setEndInput] = useState("")
  const [endFilter, setEndFilter] = useState("")
  const [outcome, setOutcome] = useState("all")
  const [offset, setOffset] = useState(0)
  const query = useQuery({
    queryKey: [
      "developer",
      "audit-logs",
      actionFilter,
      outcome,
      actorFilter,
      resourceFilter,
      statusFilter,
      requestIdFilter,
      startFilter,
      endFilter,
      offset,
    ],
    queryFn: () =>
      fetchAuditLogs(
        actionFilter,
        outcome,
        offset,
        actorFilter,
        resourceFilter,
        statusFilter,
        requestIdFilter,
        startFilter,
        endFilter,
      ),
  })

  const applyFilters = () => {
    setOffset(0)
    setActionFilter(actionInput)
    setResourceFilter(resourceInput)
    setActorFilter(actorInput)
    setStatusFilter(statusInput)
    setRequestIdFilter(requestIdInput)
    setStartFilter(startInput)
    setEndFilter(endInput)
  }

  return (
    <section aria-label="Audit logs" className="space-y-3">
      {showHeading && (
        <div>
          <h2 className="text-lg font-semibold">Audit logs</h2>
          <p className="text-sm text-muted-foreground">
            Authenticated API changes, response outcomes, and request timing.
            Payloads and credentials are never stored.
          </p>
        </div>
      )}
      <DataTable<Entry, unknown>
        title="Recent activity"
        icon={ClipboardList}
        description={
          query.data
            ? `${query.data.count} matching entries`
            : "Review recorded API changes"
        }
        filters={
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <label className="space-y-1 text-sm">
              <span className="text-muted-foreground">Action</span>
              <input
                className="h-10 w-full rounded-md border bg-background px-3 text-sm"
                value={actionInput}
                onChange={(event) => setActionInput(event.target.value)}
                onKeyDown={(event) => event.key === "Enter" && applyFilters()}
                placeholder="Filter by action"
              />
            </label>
            <label className="space-y-1 text-sm">
              <span className="text-muted-foreground">Resource</span>
              <input
                className="h-10 w-full rounded-md border bg-background px-3 text-sm"
                value={resourceInput}
                onChange={(event) => setResourceInput(event.target.value)}
                placeholder="e.g. events"
              />
            </label>
            <label className="space-y-1 text-sm">
              <span className="text-muted-foreground">Actor user ID</span>
              <input
                className="h-10 w-full rounded-md border bg-background px-3 font-mono text-xs"
                value={actorInput}
                onChange={(event) => setActorInput(event.target.value)}
                placeholder="UUID"
              />
            </label>
            <label className="space-y-1 text-sm">
              <span className="text-muted-foreground">HTTP status</span>
              <input
                type="number"
                min="100"
                max="599"
                className="h-10 w-full rounded-md border bg-background px-3 text-sm"
                value={statusInput}
                onChange={(event) => setStatusInput(event.target.value)}
                placeholder="e.g. 403"
              />
            </label>
            <label className="space-y-1 text-sm">
              <span className="text-muted-foreground">Request ID</span>
              <input
                className="h-10 w-full rounded-md border bg-background px-3 font-mono text-xs"
                value={requestIdInput}
                onChange={(event) => setRequestIdInput(event.target.value)}
                placeholder="Trace an API request"
              />
            </label>
            <label className="space-y-1 text-sm">
              <span className="text-muted-foreground">From (local time)</span>
              <input
                type="datetime-local"
                className="h-10 w-full rounded-md border bg-background px-3 text-sm"
                value={startInput}
                onChange={(event) => setStartInput(event.target.value)}
              />
            </label>
            <label className="space-y-1 text-sm">
              <span className="text-muted-foreground">To (local time)</span>
              <input
                type="datetime-local"
                className="h-10 w-full rounded-md border bg-background px-3 text-sm"
                value={endInput}
                onChange={(event) => setEndInput(event.target.value)}
              />
            </label>
            <label className="space-y-1 text-sm">
              <span className="text-muted-foreground">Outcome</span>
              <select
                className="h-10 w-full rounded-md border bg-background px-3 sm:w-40"
                value={outcome}
                onChange={(event) => {
                  setOutcome(event.target.value)
                  setOffset(0)
                }}
              >
                <option value="all">All outcomes</option>
                <option value="success">Success</option>
                <option value="failure">Failure</option>
              </select>
            </label>
            <div className="flex items-end">
              <Button type="button" variant="outline" onClick={applyFilters}>
                Apply filters
              </Button>
            </div>
          </div>
        }
        data={query.data?.data ?? []}
        getRowKey={(e) => String(e.id)}
        manual={{
          total: query.data?.count ?? 0,
          pageIndex: offset / 25,
          pageSize: 25,
          onPageChange: (p) => setOffset(p * 25),
        }}
        emptyTitle={
          query.isLoading
            ? "Loading audit logs…"
            : query.isError
              ? "Unable to load audit logs"
              : "No audit entries match these filters yet."
        }
        emptyDescription={
          query.isError ? "Reload the page to try again." : undefined
        }
        columns={[
          {
            accessorKey: "occurred_at",
            header: "Time (UTC)",
            cell: ({ row }) => (
              <span className="whitespace-nowrap">{utcTime(row.original)}</span>
            ),
          },
          {
            accessorKey: "action",
            header: "Action",
            cell: ({ row }) => (
              <span className="font-semibold">{row.original.action}</span>
            ),
          },
          {
            accessorKey: "resource",
            header: "Resource",
            cell: ({ row }) => (
              <div className="max-w-sm break-all">
                <div className="font-semibold">{row.original.resource}</div>
                <div className="font-mono text-xs text-muted-foreground">{`${row.original.method} · HTTP ${row.original.status_code}`}</div>
              </div>
            ),
          },
          {
            id: "actor",
            header: "Actor",
            accessorFn: actorName,
            cell: ({ row }) => actorName(row.original),
          },
          {
            accessorKey: "outcome",
            header: "Result",
            cell: ({ row }) => (
              <Badge
                variant="outline"
                className={statusTone(row.original.outcome)}
              >
                {row.original.outcome}
              </Badge>
            ),
          },
          {
            accessorKey: "request_id",
            header: "Request ID",
            cell: ({ row }) => (
              <span className="break-all font-mono text-xs">
                {row.original.request_id ?? "—"}
              </span>
            ),
          },
          {
            accessorKey: "duration_ms",
            header: "Duration",
            cell: ({ row }) => (
              <span className="whitespace-nowrap tabular-nums">
                {row.original.duration_ms.toFixed(2)} ms
              </span>
            ),
          },
        ]}
        selection={{
          getRowId: (e) => String(e.id),
          getRowLabel: (e) => e.action,
          csvName: "audit-logs",
          csvRows: (list) => [
            [
              "Time (UTC)",
              "Action",
              "Resource",
              "Method",
              "HTTP status",
              "Actor",
              "Result",
              "Request ID",
              "Duration (ms)",
            ],
            ...list.map((e) => [
              utcTime(e),
              e.action,
              e.resource,
              e.method,
              e.status_code,
              actorName(e),
              e.outcome,
              e.request_id ?? "",
              e.duration_ms,
            ]),
          ],
        }}
      />
    </section>
  )
}
