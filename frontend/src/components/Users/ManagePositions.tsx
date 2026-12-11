import { useMutation, useQueryClient } from "@tanstack/react-query"
import { Settings2 } from "lucide-react"
import { useState } from "react"
import { toast } from "sonner"
import { UsersService } from "@/client"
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
import { errorMessage } from "@/lib/errorMessage"
import { useOfficerPositions } from "./useOfficerPositions"

export function ManagePositions() {
  const qc = useQueryClient()
  const [managePositionsOpen, setManagePositionsOpen] = useState(false)
  const [newPositionName, setNewPositionName] = useState("")
  const positionsQuery = useOfficerPositions()
  const { positions } = positionsQuery

  const positionMutation = useMutation({
    meta: { skipGlobalInvalidation: true },
    mutationFn: () =>
      UsersService.createOfficerPosition({
        body: { name: newPositionName.trim(), is_active: true },
      }),
    onSuccess: async () => {
      toast.success("Officer position added")
      setNewPositionName("")
      await qc.invalidateQueries({ queryKey: ["officer-positions"] })
    },
    onError: (error) =>
      toast.error(errorMessage(error, "Unable to add officer position")),
  })

  return (
    <>
      <Button
        variant="outline"
        size="cta"
        onClick={() => setManagePositionsOpen(true)}
      >
        <Settings2 />
        Manage positions
      </Button>
      <Dialog open={managePositionsOpen} onOpenChange={setManagePositionsOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Manage Officer Positions</DialogTitle>
            <DialogDescription>
              Add reusable council positions. A position is separate from a
              person's system role.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="flex gap-2">
              <Input
                value={newPositionName}
                onChange={(event) => setNewPositionName(event.target.value)}
                placeholder="e.g. Recording Secretary"
              />
              <Button
                onClick={() => positionMutation.mutate()}
                disabled={!newPositionName.trim() || positionMutation.isPending}
              >
                Add
              </Button>
            </div>
            {positionsQuery.isError && (
              <p className="text-sm text-destructive">
                Unable to load officer positions.
              </p>
            )}
            <div className="max-h-64 space-y-2 overflow-y-auto">
              {positions.map((position) => (
                <div
                  key={position.id}
                  className="flex items-center justify-between rounded-md border px-3 py-2 text-sm"
                >
                  <span>{position.name}</span>
                  <span
                    className={
                      position.is_active
                        ? "text-muted-foreground"
                        : "text-destructive"
                    }
                  >
                    {position.is_active ? "Active" : "Inactive"}
                  </span>
                </div>
              ))}
              {positions.length === 0 && (
                <p className="text-sm text-muted-foreground">
                  No positions have been added yet.
                </p>
              )}
            </div>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setManagePositionsOpen(false)}
            >
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
