import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { toast } from "sonner"
import { type OfficerAccountCreate, UsersService } from "@/client"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { errorMessage } from "@/lib/errorMessage"

type OfficerImportRow = {
  row_number: number
  student_number: string
  full_name: string
  position_name: string
  payload: Record<string, string> | null
  errors: string[]
}
type OfficerImportPreview = {
  total_rows: number
  valid_rows: number
  invalid_rows: number
  can_import: boolean
  rows: OfficerImportRow[]
}

export function ImportAccounts() {
  const qc = useQueryClient()
  const [importOpen, setImportOpen] = useState(false)
  const [importFile, setImportFile] = useState<File | null>(null)
  const [importPreview, setImportPreview] =
    useState<OfficerImportPreview | null>(null)

  const previewImportMutation = useMutation({
    mutationFn: async (file: File) =>
      (await UsersService.previewOfficerImport({ body: { file } }))
        .data as unknown as OfficerImportPreview,
    onSuccess: (preview) => {
      setImportPreview(preview)
      if (preview.can_import) {
        toast.success(`Validated ${preview.valid_rows} officer rows`)
      } else {
        toast.error(
          `Found ${preview.invalid_rows} invalid row(s). Review the errors before importing.`,
        )
      }
    },
    onError: (error) =>
      toast.error(errorMessage(error, "Unable to validate import file")),
  })

  const commitImportMutation = useMutation({
    meta: { skipGlobalInvalidation: true },
    mutationFn: async () =>
      (
        await UsersService.commitOfficerImport({
          body: {
            rows: (importPreview?.rows ?? []).map(
              (row) => row.payload,
            ) as OfficerAccountCreate[],
          },
        })
      ).data as unknown as {
        created_count: number
        delivery_failures: string[]
      },
    onSuccess: async (result) => {
      toast.success(`Imported ${result.created_count} officer account(s)`)
      if (result.delivery_failures.length) {
        toast.error(
          `Email delivery failed for: ${result.delivery_failures.join(", ")}`,
        )
      }
      setImportOpen(false)
      setImportFile(null)
      setImportPreview(null)
      await qc.invalidateQueries({ queryKey: ["admin-users"] })
    },
    onError: (error) =>
      toast.error(errorMessage(error, "Unable to import accounts")),
  })

  async function downloadImportTemplate(format: "csv" | "xlsx") {
    try {
      const { data } =
        format === "csv"
          ? await UsersService.downloadOfficerImportCsvTemplate({
              responseType: "blob",
            })
          : await UsersService.downloadOfficerImportXlsxTemplate({
              responseType: "blob",
            })
      const url = URL.createObjectURL(data as Blob)
      const link = document.createElement("a")
      link.href = url
      link.download =
        format === "csv"
          ? "CCS_Officer_Import_Template.csv"
          : "CCS_Officer_Import_Template.xlsx"
      document.body.appendChild(link)
      link.click()
      link.remove()
      URL.revokeObjectURL(url)
    } catch (error) {
      toast.error(errorMessage(error, "Unable to download the import template"))
    }
  }

  return (
    <>
      <Button variant="outline" size="cta" onClick={() => setImportOpen(true)}>
        Import accounts
      </Button>
      <Dialog
        open={importOpen}
        onOpenChange={(open) => {
          setImportOpen(open)
          if (!open) {
            setImportFile(null)
            setImportPreview(null)
          }
        }}
      >
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>Import Officer Accounts</DialogTitle>
            <DialogDescription>
              Upload a CSV or XLSX file. Review validation results before
              committing the import. Files can contain up to 500 accounts.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => void downloadImportTemplate("xlsx")}
              >
                Download XLSX template
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => void downloadImportTemplate("csv")}
              >
                Download CSV template
              </Button>
            </div>
            <div className="space-y-2">
              <Label htmlFor="officer-import-file">Officer file</Label>
              <Input
                id="officer-import-file"
                type="file"
                accept=".csv,.xlsx"
                onChange={(event) => {
                  setImportFile(event.target.files?.[0] ?? null)
                  setImportPreview(null)
                }}
              />
            </div>
            <Button
              type="button"
              variant="secondary"
              onClick={() =>
                importFile && previewImportMutation.mutate(importFile)
              }
              disabled={!importFile || previewImportMutation.isPending}
            >
              {previewImportMutation.isPending
                ? "Validating…"
                : "Validate file"}
            </Button>
            {importPreview && (
              <div className="space-y-3">
                <div className="grid gap-2 sm:grid-cols-3">
                  <div className="rounded-md border p-3 text-sm">
                    Total rows: <strong>{importPreview.total_rows}</strong>
                  </div>
                  <div className="rounded-md border p-3 text-sm">
                    Valid rows: <strong>{importPreview.valid_rows}</strong>
                  </div>
                  <div className="rounded-md border p-3 text-sm">
                    Invalid rows: <strong>{importPreview.invalid_rows}</strong>
                  </div>
                </div>
                <div className="max-h-72 overflow-auto rounded-md border">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b text-left">
                        <th className="p-2">Row</th>
                        <th className="p-2">Student ID</th>
                        <th className="p-2">Account</th>
                        <th className="p-2">Validation</th>
                      </tr>
                    </thead>
                    <tbody>
                      {importPreview.rows.map((row) => (
                        <tr key={row.row_number} className="border-b align-top">
                          <td className="p-2">{row.row_number}</td>
                          <td className="p-2">{row.student_number || "—"}</td>
                          <td className="p-2">
                            {row.full_name || "Invalid row"}
                            <div className="text-xs text-muted-foreground">
                              {row.position_name || "No position"}
                            </div>
                          </td>
                          <td className="p-2">
                            {row.errors.length ? (
                              <span className="text-destructive">
                                {row.errors.join("; ")}
                              </span>
                            ) : (
                              <span className="text-muted-foreground">
                                Ready
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {!importPreview.can_import && (
                  <p className="text-sm text-destructive">
                    Import is blocked until every row is valid. Fix the source
                    file and validate it again.
                  </p>
                )}
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setImportOpen(false)}>
              Cancel
            </Button>
            <Button
              onClick={() => commitImportMutation.mutate()}
              disabled={
                !importPreview?.can_import || commitImportMutation.isPending
              }
            >
              {commitImportMutation.isPending
                ? "Importing…"
                : "Import accounts"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
