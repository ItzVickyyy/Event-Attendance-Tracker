// Full section names ("BSIT WMAD 3A") from the academic registry rows, by id.
export function registrySectionNameMap(
  sections: {
    id: string
    program_code?: string | null
    major_code?: string | null
    section_code?: string | null
    section_name: string
  }[],
) {
  return new Map(
    sections.map((section) => {
      const programCode = section.program_code?.trim() ?? ""
      const majorCode = section.major_code?.trim() ?? ""
      const sectionCode =
        section.section_code?.trim() || section.section_name.trim()
      const prefix = [programCode, majorCode].filter(Boolean).join(" ")
      const alreadyFormatted =
        prefix.length > 0 &&
        (sectionCode.toLocaleUpperCase() === prefix.toLocaleUpperCase() ||
          sectionCode
            .toLocaleUpperCase()
            .startsWith(`${prefix.toLocaleUpperCase()} `))
      return [
        section.id,
        alreadyFormatted || !prefix ? sectionCode : `${prefix} ${sectionCode}`,
      ] as [string, string]
    }),
  )
}
