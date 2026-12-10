import { zodResolver } from "@hookform/resolvers/zod"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { UserPlus } from "lucide-react"
import { useState } from "react"
import { useForm } from "react-hook-form"
import { toast } from "sonner"
import { z } from "zod"
import {
  AttendeesService,
  EventRegistrationsService,
  PeopleService,
} from "@/client"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { LoadingButton } from "@/components/ui/loading-button"
import { errorMessage } from "@/lib/errorMessage"
import { eventRosterRelatedQueryKeys } from "@/lib/eventRosterQueryKeys"

const schema = z.object({
  first_name: z.string().trim().min(1, "First name is required"),
  last_name: z.string().trim().min(1, "Last name is required"),
  contact_number: z.string().trim().optional(),
})

type FormData = z.infer<typeof schema>

const empty: FormData = { first_name: "", last_name: "", contact_number: "" }

// Registers a guest who is not a student, from the event page (View).
export function AddWalkIn({ eventId }: { eventId: string }) {
  const queryClient = useQueryClient()
  const [open, setOpen] = useState(false)
  const form = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: empty,
  })
  const errors = form.formState.errors

  const mutation = useMutation({
    meta: { skipGlobalInvalidation: true },
    mutationFn: async (data: FormData) => {
      const person = await PeopleService.createPerson({
        body: {
          first_name: data.first_name,
          last_name: data.last_name,
          contact_number: data.contact_number || null,
        },
        throwOnError: true,
      })
      const attendee = await AttendeesService.createAttendee({
        body: { person_id: person.data.id, attendee_type: "guest" },
        throwOnError: true,
      })
      return EventRegistrationsService.registrationsCreateEventRegistration({
        body: {
          event_id: eventId,
          attendee_id: attendee.data.id,
          registration_status: "registered",
        },
        throwOnError: true,
      })
    },
    onSuccess: async () => {
      toast.success("Walk-in added to this event.")
      form.reset(empty)
      setOpen(false)
      await Promise.all(
        eventRosterRelatedQueryKeys(eventId).map((queryKey) =>
          queryClient.invalidateQueries({ queryKey }),
        ),
      )
    },
    onError: (error) => {
      toast.error(errorMessage(error, "Unable to add walk-in."))
    },
  })

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        if (!next) form.reset(empty)
      }}
    >
      <DialogTrigger asChild>
        <Button variant="outline" className="min-h-12">
          <UserPlus />
          Add walk-in
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-[520px]">
        <form onSubmit={form.handleSubmit((data) => mutation.mutate(data))}>
          <DialogHeader>
            <DialogTitle>Add walk-in</DialogTitle>
            <DialogDescription>
              Register a guest who is not on the student list.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4 sm:grid-cols-2">
            <div className="grid gap-2">
              <label htmlFor="walkin-first" className="text-sm font-medium">
                First name
              </label>
              <Input
                id="walkin-first"
                aria-invalid={Boolean(errors.first_name)}
                {...form.register("first_name")}
              />
              {errors.first_name ? (
                <p className="text-sm text-destructive">
                  {errors.first_name.message}
                </p>
              ) : null}
            </div>
            <div className="grid gap-2">
              <label htmlFor="walkin-last" className="text-sm font-medium">
                Last name
              </label>
              <Input
                id="walkin-last"
                aria-invalid={Boolean(errors.last_name)}
                {...form.register("last_name")}
              />
              {errors.last_name ? (
                <p className="text-sm text-destructive">
                  {errors.last_name.message}
                </p>
              ) : null}
            </div>
            <div className="grid gap-2 sm:col-span-2">
              <label htmlFor="walkin-contact" className="text-sm font-medium">
                Contact (optional)
              </label>
              <Input id="walkin-contact" {...form.register("contact_number")} />
            </div>
          </div>
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline">
                Cancel
              </Button>
            </DialogClose>
            <LoadingButton loading={mutation.isPending} type="submit">
              Add walk-in
            </LoadingButton>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
