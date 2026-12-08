/**
 * Quiet, solid-colour shapes behind the sign-in form, so the area around it is not a flat
 * sheet. The primary colour at a few percent only (no gradients, no motion), hidden from
 * assistive technology and from print. Desktop only: on a phone the page stays plain.
 */
export function AppBackdrop() {
  return (
    <div
      aria-hidden="true"
      data-testid="app-backdrop"
      className="pointer-events-none absolute inset-0 hidden overflow-hidden print:hidden lg:block"
    >
      <div className="absolute -right-28 -top-32 size-[26rem] rounded-full bg-primary/[0.05]" />
      <div className="app-backdrop-dots absolute right-12 top-8 hidden h-40 w-40 xl:block" />
      <div className="absolute -bottom-28 -left-24 size-[22rem] rotate-12 rounded-[3rem] bg-primary/[0.05]" />
      <div className="absolute bottom-24 left-[42%] hidden size-24 rounded-full border-[10px] border-primary/[0.06] xl:block" />
      {/* Small marks: noticed only if you look for them. */}
      <div className="absolute left-[46%] top-6 hidden size-5 rounded-full border-2 border-primary/[0.09] xl:block" />
      <div className="absolute right-[26%] top-[34%] hidden size-2 rounded-full bg-primary/[0.12] xl:block" />
      <div className="absolute left-[7%] top-[22%] hidden size-1.5 rounded-full bg-primary/[0.12] xl:block" />
      <div className="app-backdrop-plus absolute left-[18%] top-[46%] hidden size-3.5 xl:block" />
      <div className="app-backdrop-plus absolute bottom-[20%] right-[16%] hidden size-3 xl:block" />
      <div className="absolute bottom-[34%] right-[8%] hidden size-3.5 rotate-12 rounded-[3px] border-2 border-primary/[0.09] xl:block" />
      <div className="app-backdrop-dots absolute bottom-10 left-[30%] hidden h-16 w-24 xl:block" />
    </div>
  )
}
