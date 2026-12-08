import { Inbox } from "lucide-react"
import type { ReactNode } from "react"

// Copied from BMIRMS `FeedbackState.tsx` (EmptyState only), English text.
type EmptyStateProps = {
  title: string
  description?: string
  // Optional next step, for example a button that adds the first record.
  action?: ReactNode
}

export function EmptyState({ title, description, action }: EmptyStateProps) {
  return (
    <div className="animate-in fade-in-0 flex flex-col items-center justify-center gap-2 p-8 text-center duration-300">
      <div className="float-soft rounded-full bg-muted p-3">
        <Inbox className="size-6 text-muted-foreground" aria-hidden="true" />
      </div>
      <p className="mt-1 text-base font-medium">{title}</p>
      {description ? (
        <p className="max-w-md text-sm text-muted-foreground">{description}</p>
      ) : null}
      {action ? <div className="mt-2">{action}</div> : null}
    </div>
  )
}
