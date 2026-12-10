import { useQuery } from "@tanstack/react-query"
import { Download } from "lucide-react"
import { ClassRepresentativesService } from "@/client"
import { AddClassRepresentative } from "@/components/ClassRepresentatives/AddClassRepresentative"
import {
  type ClassRep,
  columns,
  repKey,
  selection,
} from "@/components/ClassRepresentatives/columns"
import { downloadTemplate } from "@/components/ClassRepresentatives/downloadTemplate"
import { ImportClassRepresentatives } from "@/components/ClassRepresentatives/ImportClassRepresentatives"
import { DataTable } from "@/components/Common/DataTable"
import { Button } from "@/components/ui/button"

// The Class Representatives tab of the Accounts page (it was its own page).
// The buttons sit in the page header; the import card and table are the body.
export function ClassRepresentativesActions() {
  return (
    <>
      <Button variant="outline" onClick={downloadTemplate}>
        <Download className="mr-2 size-4" />
        CSV Template
      </Button>
      <AddClassRepresentative />
    </>
  )
}

export function ClassRepresentativesPanel() {
  const reps = useQuery({
    queryKey: ["class-representatives"],
    queryFn: async () =>
      (
        await ClassRepresentativesService.representativesListClassRepresentatives()
      ).data as unknown as { data: ClassRep[] },
  })

  return (
    <>
      <ImportClassRepresentatives />
      {reps.isError && (
        <Button variant="outline" onClick={() => void reps.refetch()}>
          Retry loading accounts
        </Button>
      )}
      <DataTable
        columns={columns}
        data={reps.data?.data ?? []}
        getRowKey={repKey}
        selection={selection}
        emptyTitle={
          reps.isLoading
            ? "Loading accounts..."
            : reps.isError
              ? "Unable to load accounts"
              : "No class representatives found"
        }
      />
    </>
  )
}
