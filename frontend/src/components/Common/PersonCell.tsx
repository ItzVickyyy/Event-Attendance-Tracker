import type { ReactNode } from "react"

// The first column of every table about people: bold name, then the ID in a
// small mono face, then the email, all stacked in one cell. Pass `onOpen` to
// make the name open the person; `badge` adds a small tag (for example "You").
export function PersonCell({
  name,
  id,
  email,
  badge,
  onOpen,
}: {
  name?: string | null
  id?: string | null
  email?: string | null
  badge?: ReactNode
  onOpen?: () => void
}) {
  const label = name || email || "—"
  return (
    <div className="min-w-32">
      <div className="font-semibold">
        {onOpen ? (
          <button
            type="button"
            className="text-left underline-offset-4 hover:underline"
            onClick={onOpen}
          >
            {label}
          </button>
        ) : (
          label
        )}
      </div>
      {id ? (
        <div className="font-mono text-xs text-muted-foreground">{id}</div>
      ) : null}
      {email && name ? (
        <div className="break-all text-xs text-muted-foreground">{email}</div>
      ) : null}
      {badge ? <div className="mt-1">{badge}</div> : null}
    </div>
  )
}
