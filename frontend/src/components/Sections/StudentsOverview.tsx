import { Cpu, Laptop, Layers, UsersRound } from "lucide-react"

import { SummaryCard } from "@/components/Common/SummaryCard"

// The four figures above the Students page table, in the Dashboard summary
// card layout. Student counts add up the `enrolled` of each section of the
// selected academic year, by program (BSIT, BSCS), as the Dashboard does.
export function StudentsOverview({
  sections,
  loading,
}: {
  sections: { program_code: string; enrolled: number }[] | undefined
  loading: boolean
}) {
  const count = (match: (program: string) => boolean) =>
    sections
      ? sections
          .filter((section) => match(section.program_code))
          .reduce((total, section) => total + section.enrolled, 0)
      : undefined

  return (
    <section
      aria-label="Overview"
      className="grid grid-cols-2 gap-3 sm:gap-4 2xl:grid-cols-4"
    >
      <SummaryCard
        title="Sections"
        value={sections?.length}
        loading={loading}
        description="Sections in the selected academic year"
        icon={Layers}
      />
      <SummaryCard
        title="Total Students"
        value={count(() => true)}
        loading={loading}
        description="Students enrolled in the selected academic year"
        icon={UsersRound}
      />
      <SummaryCard
        title="IT Students"
        value={count((program) => program === "BSIT")}
        loading={loading}
        description="Enrolled students in BSIT"
        icon={Laptop}
      />
      <SummaryCard
        title="CS Students"
        value={count((program) => program === "BSCS")}
        loading={loading}
        description="Enrolled students in BSCS"
        icon={Cpu}
      />
    </section>
  )
}
