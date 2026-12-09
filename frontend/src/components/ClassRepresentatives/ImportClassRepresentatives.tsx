import { useQueryClient } from "@tanstack/react-query"
import { FileUp } from "lucide-react"
import { useState } from "react"
import { toast } from "sonner"
import { client as apiClient } from "@/client/client.gen"
import { formDataBodySerializer } from "@/client/core/bodySerializer.gen"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { errorMessage } from "@/lib/errorMessage"

export function ImportClassRepresentatives() {
  const client = useQueryClient()
  const [importFile, setImportFile] = useState<File | null>(null)
  const [importing, setImporting] = useState(false)
  const importRepresentatives = async () => {
    if (!importFile) return
    setImporting(true)
    try {
      // This route is left out of the OpenAPI schema, so it has no SDK method.
      const { data: result } = await apiClient.post<
        { 200: { created_count: number; delivery_failures?: string[] } },
        unknown,
        true
      >({
        ...formDataBodySerializer,
        url: "/api/v1/class-representatives/import",
        body: { file: importFile },
        headers: { "Content-Type": null },
        throwOnError: true,
        security: [{ scheme: "bearer", type: "http" }],
      })
      if (
        Array.isArray(result.delivery_failures) &&
        result.delivery_failures.length
      ) {
        toast.warning(
          `Created ${result.created_count} account(s), but email delivery failed for: ${result.delivery_failures.join(", ")}`,
        )
      } else {
        toast.success(
          `Imported ${result.created_count} Class Representative account(s)`,
        )
      }
      setImportFile(null)
      await client.invalidateQueries({ queryKey: ["class-representatives"] })
    } catch (error) {
      toast.error(errorMessage(error, "Import failed"))
    } finally {
      setImporting(false)
    }
  }
  return (
    <Card>
      <CardHeader>
        <CardTitle>Import Class Representatives</CardTitle>
        <p className="text-sm text-muted-foreground">
          Upload a CSV using the template. Every row is validated before
          accounts are created.
        </p>
      </CardHeader>
      <CardContent className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <div className="flex-1 space-y-2">
          <Label htmlFor="class-rep-import-file">CSV file</Label>
          <Input
            id="class-rep-import-file"
            type="file"
            accept=".csv,text/csv"
            onChange={(event) => setImportFile(event.target.files?.[0] ?? null)}
          />
        </div>
        <Button
          onClick={() => void importRepresentatives()}
          disabled={!importFile || importing}
        >
          <FileUp className="mr-2 size-4" />
          {importing ? "Importing…" : "Import representatives"}
        </Button>
      </CardContent>
    </Card>
  )
}
