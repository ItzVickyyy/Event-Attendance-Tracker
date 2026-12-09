import { useQuery } from "@tanstack/react-query"
import { Cpu, Laptop, Layers, UsersRound, VenusAndMars } from "lucide-react"
import { type CSSProperties, useState } from "react"

import { AcademicRegistryService } from "@/client"
import { AnimatedNumber } from "@/components/Common/AnimatedNumber"
import { Skeleton } from "@/components/ui/skeleton"
import { useAcademicYear } from "@/context/AcademicYearContext"
import { statCycle, statTones } from "@/lib/statTones"
import {
  type ActiveKey,
  CardTitle,
  Donut,
  fade,
  fmtPercent,
  hoverMove,
  Legend,
  percent,
  type Segment,
} from "./Donut"

// Population cards for the Dashboard, laid out like BMIRMS
// `PopulationOverview.tsx` (three number cards, a ring, a column chart). Every
// figure is the number of students enrolled in the selected academic year,
// added up from the section registry (the `enrolled` count of each section, by
// program and major).
//
// Sex Breakdown: EAT stores no sex for a student yet (the person record has
// name, contact number and email only), so `useSexCounts` returns zeros and the
// card shows its empty text until the column and the counts exist.

// The Computer Science major first, then the IT majors.
const majorOrder = ["IS", "AMG", "SMP", "WMAD"] as const

function StatCard({
  title,
  value,
  note,
  loading,
  icon: Icon,
}: {
  title: string
  value: number | undefined
  note?: string
  loading: boolean
  icon: typeof UsersRound
}) {
  return (
    // From sm: icon tile and label at the left, number and note centred; label,
    // number and note sizes match the Dashboard summary cards.
    <article
      className={`flex min-w-0 flex-col items-stretch gap-2 rounded-xl border bg-card p-2 text-left shadow-sm sm:gap-3 sm:p-5 ${hoverMove}`}
    >
      <div className="flex items-center justify-center gap-2 sm:justify-start sm:gap-3">
        {/* Phone: no icon, the label is centred. */}
        <span className="hidden shrink-0 rounded-lg bg-brand/10 p-2.5 text-brand sm:block">
          <Icon className="size-5" aria-hidden="true" />
        </span>
        <p className="min-w-0 text-center text-[clamp(0.75rem,3.3vw,1rem)] leading-tight font-semibold tracking-tight whitespace-nowrap text-foreground sm:text-left sm:text-base">
          {title}
        </p>
      </div>
      <div className="flex flex-1 flex-col items-center justify-start gap-1 sm:justify-center">
        <p className="stat-figure text-center text-2xl sm:text-3xl 2xl:text-4xl">
          {value !== undefined ? (
            <AnimatedNumber value={value} />
          ) : loading ? (
            <Skeleton className="h-8 w-20 2xl:h-9" />
          ) : (
            "–"
          )}
        </p>
        {note && value !== undefined ? (
          <p className="text-center text-[11px] leading-tight text-muted-foreground sm:text-sm">
            {note}
          </p>
        ) : null}
      </div>
    </article>
  )
}

type SexCounts = { male: number; female: number }

// Placeholder until the backend stores a sex for each student.
function useSexCounts(): SexCounts {
  return { male: 0, female: 0 }
}

export function PopulationOverview() {
  const { activeAcademicYear } = useAcademicYear()
  const query = useQuery({
    queryKey: ["dashboard", "population", activeAcademicYear?.id],
    queryFn: async () =>
      (
        await AcademicRegistryService.registryReadSections({
          query: { academic_year_id: activeAcademicYear?.id },
        })
      ).data,
    enabled: Boolean(activeAcademicYear),
  })
  const sex = useSexCounts()
  const [sexActive, setSexActive] = useState<ActiveKey>(null)
  const [majorActive, setMajorActive] = useState<ActiveKey>(null)

  const sections = query.data?.data
  const sum = (match: (row: NonNullable<typeof sections>[number]) => boolean) =>
    (sections ?? []).filter(match).reduce((acc, row) => acc + row.enrolled, 0)
  const total = sections ? sum(() => true) : undefined
  const it = sections ? sum((row) => row.program_code === "BSIT") : undefined
  const cs = sections ? sum((row) => row.program_code === "BSCS") : undefined
  const majors = majorOrder.map((code) => {
    const row = sections?.find((item) => item.major_code === code)
    return {
      code,
      name: row?.major_name ?? code,
      count: sum((item) => item.major_code === code),
      // The share is of the major's own program (IT or CS).
      program: row?.program_code === "BSCS" ? "CS" : "IT",
      programTotal: row?.program_code === "BSCS" ? (cs ?? 0) : (it ?? 0),
    }
  })
  const maxMajor = Math.max(1, ...majors.map((item) => item.count))
  const ready = sections !== undefined

  const sexSegments: Segment[] = [
    { key: "male", label: "Male", value: sex.male, tone: "blue" },
    { key: "female", label: "Female", value: sex.female, tone: "rose" },
  ]
  const sexTotal = sex.male + sex.female

  const card =
    "flex min-w-0 flex-col rounded-xl border bg-card p-4 shadow-sm sm:p-5"

  return (
    <section
      aria-label="Population overview"
      className="grid min-w-0 gap-4 sm:grid-cols-6 xl:grid-cols-24"
    >
      <div className="grid min-w-0 grid-cols-3 gap-2 sm:col-span-6 sm:gap-4 xl:col-span-12">
        <StatCard
          title="Total Students"
          value={total}
          note="Students enrolled"
          loading={query.isLoading}
          icon={UsersRound}
        />
        <StatCard
          title="IT Students"
          value={it}
          note={
            total !== undefined && it !== undefined
              ? `${fmtPercent(percent(it, total))}% of population`
              : undefined
          }
          loading={query.isLoading}
          icon={Laptop}
        />
        <StatCard
          title="CS Students"
          value={cs}
          note={
            total !== undefined && cs !== undefined
              ? `${fmtPercent(percent(cs, total))}% of population`
              : undefined
          }
          loading={query.isLoading}
          icon={Cpu}
        />
      </div>

      <article className={`${card} sm:col-span-3 xl:col-span-6`}>
        <CardTitle icon={VenusAndMars}>Sex Breakdown</CardTitle>
        <div className="@container mt-3 flex flex-1 flex-col justify-center">
          {!ready ? (
            <Skeleton
              className="mx-auto size-36 rounded-full sm:size-40"
              aria-hidden="true"
            />
          ) : sexTotal === 0 ? (
            <p className="text-center text-sm text-muted-foreground">
              No sex data recorded yet.
            </p>
          ) : (
            <div className="flex flex-col items-center justify-center gap-4 @[14.75rem]:flex-row @[20rem]:grid @[20rem]:grid-cols-[1fr_auto_1fr]">
              <span className="hidden @[20rem]:block" aria-hidden="true" />
              <Donut
                segments={sexSegments}
                total={sexTotal}
                totalLabel="Students"
                active={sexActive}
                onActive={setSexActive}
              />
              <Legend
                segments={sexSegments}
                active={sexActive}
                onActive={setSexActive}
              />
            </div>
          )}
        </div>
      </article>

      <article className={`${card} sm:col-span-3 xl:col-span-6`}>
        <CardTitle icon={Layers}>Major Brackets</CardTitle>
        <div className="mt-3 flex flex-1 flex-col justify-center">
          {query.isError ? (
            <p className="text-center text-sm text-muted-foreground">
              Unable to load the population.
            </p>
          ) : ready ? (
            <ul className="flex h-24 items-end gap-1.5 border-b">
              {majors.map((item, index) => (
                <li
                  key={item.code}
                  title={`${item.name}: ${item.count.toLocaleString()} (${fmtPercent(percent(item.count, item.programTotal))}% of ${item.program} students)`}
                  className={`flex h-full min-w-0 flex-1 cursor-default flex-col justify-end transition-opacity duration-200 motion-reduce:transition-none ${fade(majorActive, item.code)}`}
                  onMouseEnter={() => setMajorActive(item.code)}
                  onMouseLeave={() => setMajorActive(null)}
                >
                  <span
                    className={`mb-1 text-center text-xs tabular-nums ${majorActive === item.code ? "font-semibold text-foreground" : "text-muted-foreground"}`}
                  >
                    {item.count.toLocaleString()}
                  </span>
                  <div
                    className={`bar-rise mx-auto w-full max-w-12 rounded-t-md ${statTones[statCycle[index % statCycle.length]].bg}`}
                    style={
                      {
                        height: `${(item.count / maxMajor) * 80}%`,
                        minHeight: item.count > 0 ? "4px" : "0",
                        "--bar-delay": `${index * 60}ms`,
                      } as CSSProperties
                    }
                  />
                </li>
              ))}
            </ul>
          ) : (
            <Skeleton className="h-24 w-full" aria-hidden="true" />
          )}
          {ready ? (
            <ul className="mt-2 flex gap-1.5">
              {majors.map((item) => (
                <li
                  key={item.code}
                  className={`min-w-0 flex-1 whitespace-nowrap text-center text-xs transition-opacity duration-200 motion-reduce:transition-none ${majorActive === item.code ? "font-semibold text-foreground" : "text-muted-foreground"} ${fade(majorActive, item.code)}`}
                >
                  {item.code}
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      </article>
    </section>
  )
}
