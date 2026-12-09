import { useQuery } from "@tanstack/react-query"
import { createFileRoute } from "@tanstack/react-router"
import { Download, GraduationCap } from "lucide-react"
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

export const Route = createFileRoute(
  "/_layout/administration/class-representatives",
)({
  component: ClassRepresentatives,
  head: () => ({
    meta: [{ title: "Class Representatives - Event Attendance Tracker" }],
  }),
})

function ClassRepresentatives() {
  const reps = useQuery({
    queryKey: ["class-representatives"],
    queryFn: async () =>
      (
        await ClassRepresentativesService.representativesListClassRepresentatives()
      ).data as unknown as { data: ClassRep[] },
  })

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
          Class Representatives
        </h1>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={downloadTemplate}>
            <Download className="mr-2 size-4" />
            CSV Template
          </Button>
          <AddClassRepresentative />
        </div>
      </div>
      <ImportClassRepresentatives />
      {reps.isError && (
        <Button variant="outline" onClick={() => void reps.refetch()}>
          Retry loading accounts
        </Button>
      )}
      <DataTable
        title="Accounts"
        icon={GraduationCap}
        description="Class Representative accounts and their section assignments."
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
    </div>
  )
}
