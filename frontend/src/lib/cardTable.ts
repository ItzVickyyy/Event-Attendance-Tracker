// Tables that turn into cards when their own box is narrow (copied from BMIRMS
// `lib/cardTable.ts`, first layout only). A container query on the scrolling box
// (container name "cards", so the sidebar is accounted for) picks the layout:
// from 59rem a normal table, below it every row is a card: first cell on its own
// line, the other cells wrapped side by side with their column name in front, the
// buttons last. The Actions cell is no longer sticky there. The header row stays
// as a wrapping bar so sorting (and "select page" later) still work: `index.css`
// `.card-head-*` shows only the headings with a button. The class strings are
// written out in full so Tailwind can see them; `index.css` switches off the
// Actions edge shadow.
export const cardTable = {
  box: "@container/cards overflow-x-auto",
  table: "@max-[59rem]/cards:block",
  head: "card-head-cards",
  body: "@max-[59rem]/cards:block",
  row: "@max-[59rem]/cards:flex @max-[59rem]/cards:flex-wrap @max-[59rem]/cards:gap-x-4 @max-[59rem]/cards:gap-y-1 @max-[59rem]/cards:px-4 @max-[59rem]/cards:py-3",
  cell: "@max-[59rem]/cards:block @max-[59rem]/cards:p-0",
  full: "@max-[59rem]/cards:block @max-[59rem]/cards:w-full @max-[59rem]/cards:p-0",
  // The title cell when it is not the first column: leads the card, label hidden.
  titleFirst: "@max-[59rem]/cards:order-first",
  labelled:
    "@max-[59rem]/cards:block @max-[59rem]/cards:p-0 @max-[59rem]/cards:before:mr-1 @max-[59rem]/cards:before:text-xs @max-[59rem]/cards:before:text-muted-foreground @max-[59rem]/cards:before:content-[attr(data-label)]",
  actions:
    "@max-[59rem]/cards:static @max-[59rem]/cards:block @max-[59rem]/cards:w-full @max-[59rem]/cards:bg-transparent @max-[59rem]/cards:p-0 @max-[59rem]/cards:pt-1",
  // Batch selection (278): a checkbox column in table mode; in card mode the box
  // sits at the card's top-right corner and the name cell leaves room for it.
  // `selectRow` goes on the <tr>, `selectName` on the name cell.
  select:
    "w-11 @max-[59rem]/cards:absolute @max-[59rem]/cards:right-2 @max-[59rem]/cards:top-2 @max-[59rem]/cards:block @max-[59rem]/cards:w-auto @max-[59rem]/cards:p-0",
  selectRow: "@max-[59rem]/cards:relative",
  selectName: "@max-[59rem]/cards:pr-9",
} as const
