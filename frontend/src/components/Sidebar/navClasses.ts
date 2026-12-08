// Quiet light text and icons on the solid dark panel. The current page gets a
// soft white band, white semibold text and a thin gold marker on its left edge.
export const NAV_BUTTON_CLASS = [
  "nav-react",
  "relative rounded-md transition-[background-color,color]",
  "text-sidebar-foreground/75 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
  "before:absolute before:left-0 before:top-1/2 before:h-5 before:w-[3px]",
  "before:-translate-y-1/2 before:rounded-r-sm before:bg-sidebar-primary before:opacity-0",
  "before:transition-opacity data-[active=true]:before:opacity-100",
  "data-[active=true]:bg-sidebar-accent data-[active=true]:text-sidebar-accent-foreground",
  "data-[active=true]:font-semibold",
].join(" ")

// The label keeps its open width, so while the sidebar slides it is clipped
// rather than re-truncated. It fades out first and fades in last.
export const NAV_LABEL_CLASS = [
  "block w-[calc(var(--sidebar-width)-3.5rem)] shrink-0 truncate whitespace-nowrap",
  "transition-opacity duration-150 ease-out",
  "group-data-[collapsible=icon]:opacity-0",
  "group-data-[state=expanded]:delay-150",
].join(" ")
