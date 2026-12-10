import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { createFileRoute, redirect } from "@tanstack/react-router"
import type { ColumnDef } from "@tanstack/react-table"
import {
  AlertTriangle,
  CheckCircle2,
  DatabaseBackup,
  Download,
  HardDrive,
  ShieldCheck,
  XCircle,
} from "lucide-react"
import { toast } from "sonner"
import { type BackupRunPublic, BackupsService, UsersService } from "@/client"
import { DataTable } from "@/components/Common/DataTable"
import { SummaryCard } from "@/components/Common/SummaryCard"
import { statusTone } from "@/components/Common/statusStyles"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { errorMessage } from "@/lib/errorMessage"

export const Route = createFileRoute("/_layout/administration/backup-restore")({
  component: BackupRestore,
  beforeLoad: async () => {
    const { data: user } = await UsersService.readUserMe()
    if (!(user.is_superuser || user.role === "super_admin")) {
      throw redirect({ to: "/dashboard" })
    }
  },
  head: () => ({
    meta: [{ title: "Backup and Restore - Event Attendance Tracker" }],
  }),
})

const QUERY_KEY = ["backups"]

const dateTime = (value?: string | null) =>
  value
    ? new Date(value).toLocaleString("en-PH", {
        month: "short",
        day: "2-digit",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit",
      })
    : "—"

const fileSize = (bytes?: number | null) => {
  if (bytes === null || bytes === undefined) return "—"
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

const statusText = (run: BackupRunPublic) =>
  run.status === "ok"
    ? run.file_exists
      ? "Good"
      : "File missing"
    : run.status === "running"
      ? "Running"
      : "Failed"

function BackupRestore() {
  const queryClient = useQueryClient()
  const query = useQuery({
    queryKey: QUERY_KEY,
    queryFn: async () => (await BackupsService.listBackups()).data,
  })
  const backups = query.data?.data ?? []
  const toolAvailable = query.data?.tool_available ?? true

  const refresh = () => queryClient.invalidateQueries({ queryKey: QUERY_KEY })
  const create = useMutation({
    mutationFn: () => BackupsService.createBackup(),
    onSuccess: ({ data }) => {
      if (data.status === "ok") toast.success("Backup created")
      else toast.error(data.error ?? "The backup failed")
    },
    onError: (error) => toast.error(errorMessage(error, "Backup not started")),
    onSettled: refresh,
  })
  const verify = useMutation({
    mutationFn: (id: string) =>
      BackupsService.verifyBackup({ path: { backup_id: id } }),
    onSuccess: ({ data }) => {
      if (data.status === "ok" && data.file_exists)
        toast.success("The backup is good")
      else toast.error(data.error ?? "The backup could not be checked")
    },
    onError: (error) =>
      toast.error(errorMessage(error, "The backup could not be checked")),
    onSettled: refresh,
  })

  const download = async (run: BackupRunPublic) => {
    try {
      const response = await BackupsService.downloadBackup({
        path: { backup_id: run.id },
        responseType: "blob",
      } as Parameters<typeof BackupsService.downloadBackup>[0])
      const url = URL.createObjectURL(response.data as unknown as Blob)
      const link = document.createElement("a")
      link.href = url
      link.download = run.file_name ?? "backup.dump"
      document.body.appendChild(link)
      link.click()
      link.remove()
      URL.revokeObjectURL(url)
    } catch (error) {
      toast.error(errorMessage(error, "Unable to download the backup"))
    }
  }

  const good = backups.filter((run) => run.status === "ok").length
  const failed = backups.filter((run) => run.status === "failed").length

  const columns: ColumnDef<BackupRunPublic>[] = [
    {
      id: "created",
      header: "Created",
      accessorFn: (run) => run.started_at,
      cell: ({ row }) => (
        <div>
          <p className="font-medium">{dateTime(row.original.started_at)}</p>
          <p className="break-all font-mono text-xs text-muted-foreground">
            {row.original.file_name ?? "—"}
          </p>
        </div>
      ),
    },
    {
      id: "kind",
      header: "Type",
      accessorFn: (run) => (run.kind === "manual" ? "Manual" : "Scheduled"),
    },
    {
      id: "status",
      header: "Status",
      accessorFn: statusText,
      cell: ({ row }) => (
        <div className="grid gap-1">
          <Badge
            variant="outline"
            className={statusTone(
              row.original.status === "ok"
                ? row.original.file_exists
                  ? "success"
                  : "pending"
                : row.original.status === "running"
                  ? "pending"
                  : "failure",
            )}
          >
            {statusText(row.original)}
          </Badge>
          {row.original.error ? (
            <p className="max-w-xs text-xs text-muted-foreground">
              {row.original.error}
            </p>
          ) : null}
        </div>
      ),
    },
    {
      id: "size",
      header: "Size",
      accessorFn: (run) => run.size_bytes ?? -1,
      cell: ({ row }) => fileSize(row.original.size_bytes),
    },
    {
      id: "checked",
      header: "Last checked",
      accessorFn: (run) => run.verified_at ?? "",
      cell: ({ row }) => dateTime(row.original.verified_at),
    },
    {
      id: "by",
      header: "Made by",
      accessorFn: (run) => run.created_by_email ?? "",
      cell: ({ row }) => row.original.created_by_email ?? "System",
    },
    {
      id: "actions",
      header: "Actions",
      cell: ({ row }) => {
        const run = row.original
        const usable = run.status === "ok" && run.file_exists
        return (
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="tintTeal"
              className="min-h-11"
              title="Check backup"
              disabled={run.status !== "ok" || verify.isPending}
              onClick={() => verify.mutate(run.id)}
            >
              <ShieldCheck aria-hidden="true" />
              Check
            </Button>
            <Button
              type="button"
              variant="tintBlue"
              className="min-h-11"
              title="Download backup"
              disabled={!usable}
              onClick={() => download(run)}
            >
              <Download aria-hidden="true" />
              Download
            </Button>
          </div>
        )
      },
    },
  ]

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
          Backup and Restore
        </h1>
        <Button
          type="button"
          variant="cta"
          size="cta"
          disabled={create.isPending || !toolAvailable}
          onClick={() => create.mutate()}
        >
          <DatabaseBackup aria-hidden="true" />
          {create.isPending ? "Backing up..." : "Back up now"}
        </Button>
      </div>
      {!toolAvailable ? (
        <p
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-200"
        >
          <AlertTriangle
            aria-hidden="true"
            className="mt-0.5 size-4 shrink-0"
          />
          Backups are not set up on this computer. The backend needs the
          PostgreSQL tools and a writable backups folder (see the Docker setup).
        </p>
      ) : null}
      <section
        aria-label="Overview"
        className="grid grid-cols-2 gap-3 sm:gap-4 2xl:grid-cols-4"
      >
        <SummaryCard
          title="Backups"
          value={query.data?.count}
          loading={query.isLoading}
          description="Backups in the history"
          icon={DatabaseBackup}
        />
        <SummaryCard
          title="Good"
          value={query.isLoading ? undefined : good}
          loading={query.isLoading}
          description="Finished and checked"
          icon={CheckCircle2}
        />
        <SummaryCard
          title="Failed"
          value={query.isLoading ? undefined : failed}
          loading={query.isLoading}
          description="Backups that did not finish"
          icon={XCircle}
        />
        <SummaryCard
          title="Copies kept"
          value={query.data?.keep_copies}
          loading={query.isLoading}
          description="Older files are removed"
          icon={HardDrive}
        />
      </section>
      <DataTable
        columns={columns}
        data={backups}
        getRowKey={(run) => run.id}
        title="Backup history"
        description="Every backup of the database, newest first."
        emptyTitle={
          query.isError
            ? "Unable to load the backups"
            : query.isLoading
              ? "Loading backups..."
              : "No backups yet"
        }
        emptyDescription="Use Back up now to make the first one."
      />
    </div>
  )
}
