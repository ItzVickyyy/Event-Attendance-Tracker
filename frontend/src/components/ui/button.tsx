import * as React from "react"
import { Slot } from "@radix-ui/react-slot"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "@/lib/utils"

// Solid colored buttons for table tools (--action-* colors, index.css). The tone sets --tone: the fill is the
// tone, a little darker in light mode; in dark mode the fill is light, so the text is dark.
const tint = (tone: string) =>
  `${tone} border border-transparent bg-[color-mix(in_oklab,var(--tone)_88%,black)] text-white shadow-xs hover:bg-[color-mix(in_oklab,var(--tone)_76%,black)] dark:bg-[var(--tone)] dark:text-[oklch(0.2_0.02_260)] dark:hover:bg-[color-mix(in_oklab,var(--tone)_85%,white)]`

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-medium transition-colors duration-150 disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50 [&_svg]:pointer-events-none [&_svg:not([class*='size-'])]:size-4 shrink-0 [&_svg]:shrink-0 outline-none focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-background aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 aria-invalid:border-destructive active:translate-y-px motion-reduce:transform-none",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground shadow-xs hover:bg-primary/90",
        destructive: "bg-destructive text-white shadow-xs hover:bg-destructive/90 focus-visible:ring-destructive/30",
        outline: "border bg-background hover:bg-accent hover:text-accent-foreground",
        secondary: "bg-secondary text-secondary-foreground hover:bg-secondary/80",
        ghost: "hover:bg-accent hover:text-accent-foreground",
        // Main call to action at the top right of a page: solid fill with a soft ring (copied from BMIRMS).
        cta: "bg-primary text-primary-foreground shadow-md ring-2 ring-primary/25 ring-offset-2 ring-offset-background hover:bg-primary/90 hover:shadow-lg",
        link: "text-primary underline-offset-4 hover:underline",
        tintBlue: tint("[--tone:var(--action-blue)]"),
        tintGreen: tint("[--tone:var(--action-green)]"),
        tintTeal: tint("[--tone:var(--action-teal)]"),
        tintAmber: tint("[--tone:var(--action-amber)]"),
        tintRose: tint("[--tone:var(--action-rose)]"),
        tintViolet: tint("[--tone:var(--action-violet)]"),
        // The three-dot (More) button of a table row: a soft brand-coloured button (copied from BMIRMS).
        tintMore:
          "border-2 border-brand/45 bg-brand/10 text-brand shadow-xs hover:border-brand hover:bg-brand/20 data-[state=open]:border-brand data-[state=open]:bg-brand/20",
      },
      size: {
        default: "h-10 min-w-20 px-4 py-2 has-[>svg]:px-3",
        sm: "h-8 rounded-md gap-1.5 px-3 has-[>svg]:px-2.5",
        lg: "h-11 rounded-md px-6 has-[>svg]:px-4",
        icon: "size-10",
        "icon-sm": "size-8",
        "icon-lg": "size-11",
        cta: "h-12 gap-2 px-6 text-base font-semibold has-[>svg]:px-5 [&_svg:not([class*='size-'])]:size-5",
      },
    },
    defaultVariants: { variant: "default", size: "default" },
  },
)

function Button({ className, variant, size, asChild = false, ...props }: React.ComponentProps<"button"> & VariantProps<typeof buttonVariants> & { asChild?: boolean }) {
  const Comp = asChild ? Slot : "button"
  return <Comp data-slot="button" className={cn(buttonVariants({ variant, size, className }))} {...props} />
}

export { Button, buttonVariants }
