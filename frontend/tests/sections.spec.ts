import { expect, test } from "@playwright/test"

test("section details distinguish server failures from missing sections and can retry", async ({
  page,
}) => {
  const sectionId = "550e8400-e29b-41d4-a716-446655440000"
  let failSectionRequest = true
  let interceptedRequests = 0

  await page.route("**/*", async (route) => {
    const url = new URL(route.request().url())
    if (
      url.pathname.includes("/api/v1/academic-sections/") &&
      url.pathname !== "/api/v1/academic-sections/"
    ) {
      interceptedRequests += 1
      if (failSectionRequest) {
        await route.fulfill({
          status: 500,
          contentType: "application/json",
          body: JSON.stringify({ detail: "Simulated section request failure" }),
        })
        return
      }
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          id: sectionId,
          section_name: "WMAD 3A",
          program_id: "test-program",
          year_level: "3rd Year",
          academic_year: "2026-2027",
        }),
      })
      return
    }
    await route.continue()
  })

  await page.goto(`/sections/${sectionId}`)
  await expect.poll(() => interceptedRequests).toBeGreaterThan(0)
  await expect(page.getByText("Unable to load section details.")).toBeVisible({
    timeout: 15000,
  })
  await expect(page.getByText("Section not found.")).toHaveCount(0)
  await expect(
    page.getByRole("button", { name: "Retry loading section" }),
  ).toBeVisible()

  failSectionRequest = false
  await page.getByRole("button", { name: "Retry loading section" }).click()
  await expect(page.getByRole("heading", { name: "WMAD 3A" })).toBeVisible()
})

test("section students page distinguishes section loading failures and can retry", async ({
  page,
}) => {
  const sectionId = "550e8400-e29b-41d4-a716-446655440001"
  let failSectionRequest = true
  let interceptedRequests = 0

  await page.route("**/*", async (route) => {
    const url = new URL(route.request().url())
    if (
      url.pathname.includes("/api/v1/academic-sections/") &&
      url.pathname !== "/api/v1/academic-sections/"
    ) {
      interceptedRequests += 1
      if (failSectionRequest) {
        await route.fulfill({
          status: 500,
          contentType: "application/json",
          body: JSON.stringify({ detail: "Simulated section request failure" }),
        })
        return
      }
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          id: sectionId,
          section_name: "WMAD 3A",
          program_id: "test-program",
          year_level: "3rd Year",
          academic_year: "2026-2027",
        }),
      })
      return
    }
    await route.continue()
  })

  await page.goto(`/sections/${sectionId}/students`)
  await expect.poll(() => interceptedRequests).toBeGreaterThan(0)
  await expect(page.getByText("Unable to load section details.")).toBeVisible({
    timeout: 15000,
  })
  await expect(page.getByText("Section not found.")).toHaveCount(0)
  await expect(
    page.getByRole("button", { name: "Retry loading section" }),
  ).toBeVisible()

  failSectionRequest = false
  await page.getByRole("button", { name: "Retry loading section" }).click()
  await expect(page.getByRole("heading", { name: "WMAD 3A" })).toBeVisible()
})

test("section students page paginates students and resets the page when filtering", async ({
  page,
}) => {
  const sectionId = "550e8400-e29b-41d4-a716-446655440010"
  const programId = "750e8400-e29b-41d4-a716-446655440010"
  const students = Array.from({ length: 25 }, (_, index) => ({
    id: `650e8400-e29b-41d4-a716-${String(index + 1).padStart(12, "0")}`,
    person_id: `750e8400-e29b-41d4-a716-${String(index + 1).padStart(12, "0")}`,
    student_number: `ROSTER-${String(index + 1).padStart(3, "0")}`,
    person_name: `Student Example ${index + 1}`,
    academic_status: "regular",
    section_id: sectionId,
  }))

  await page.route(
    `**/api/v1/academic-sections/${sectionId}`,
    async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          id: sectionId,
          section_name: "BSIT 3A",
          section_code: "3A",
          program_id: programId,
          year_level: "3rd Year",
          academic_year: "2026-2027",
        }),
      })
    },
  )
  await page.route("**/api/v1/academic-programs**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        data: [
          {
            id: programId,
            program_code: "BSIT",
            program_name: "Bachelor of Science in Information Technology",
          },
        ],
        count: 1,
      }),
    })
  })
  await page.route("**/api/v1/students**", async (route) => {
    const url = new URL(route.request().url())
    if (url.searchParams.get("section_id") !== sectionId) {
      await route.continue()
      return
    }
    const search = url.searchParams.get("search") ?? ""
    const skip = Number(url.searchParams.get("skip") ?? 0)
    const limit = Number(url.searchParams.get("limit") ?? 10)
    const matches = students.filter((student) =>
      student.student_number.includes(search),
    )
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        data: matches.slice(skip, skip + limit),
        count: matches.length,
      }),
    })
  })

  await page.goto(`/sections/${sectionId}/students`)
  await expect(page.getByText("Page 1 of 3")).toBeVisible()
  await expect(page.getByText("ROSTER-001").first()).toBeVisible()
  await expect(page.getByText("ROSTER-010").first()).toBeVisible()
  await expect(page.getByText("ROSTER-011")).toHaveCount(0)

  await page.getByRole("button", { name: "Next" }).click()
  await expect(page.getByText("Page 2 of 3")).toBeVisible()
  await expect(page.getByText("ROSTER-011").first()).toBeVisible()
  await expect(page.getByText("ROSTER-001")).toHaveCount(0)

  await page
    .getByRole("textbox", { name: "Filter students in section" })
    .fill("ROSTER-024")
  await expect(page.getByText("Page 1 of 1")).toBeVisible()
  await expect(page.getByText("ROSTER-024").first()).toBeVisible()
})

test("credential dialog retries failed credential lookup without claiming no card is registered", async ({
  page,
}) => {
  const sectionId = "550e8400-e29b-41d4-a716-446655440020"
  const yearId = "550e8400-e29b-41d4-a716-446655440021"
  const studentId = "650e8400-e29b-41d4-a716-446655440020"
  const personId = "750e8400-e29b-41d4-a716-446655440020"
  const attendeeId = "850e8400-e29b-41d4-a716-446655440020"
  let credentialAttempts = 0

  await page.route("**/api/v1/academic-registry/**", async (route) => {
    const url = new URL(route.request().url())
    if (url.pathname.endsWith("/academic-years")) {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          data: [
            {
              id: yearId,
              academic_year: "2026-2027",
              is_current: true,
            },
          ],
        }),
      })
      return
    }
    if (url.pathname.endsWith(`/sections/${sectionId}/students`)) {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          data: [
            {
              id: studentId,
              person_id: personId,
              attendee_id: attendeeId,
              student_number: "CRED-001",
              first_name: "Credential",
              last_name: "Test",
              middle_name: null,
              extension: null,
              student_status: "regular",
            },
          ],
          count: 1,
        }),
      })
      return
    }
    if (url.pathname.endsWith(`/students/${studentId}`)) {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          id: studentId,
          person_id: personId,
          attendee_id: attendeeId,
          student_number: "CRED-001",
          first_name: "Credential",
          middle_name: "",
          last_name: "Test",
          extension: "",
          student_status: "regular",
          nfc_registered: false,
          qr_registered: false,
        }),
      })
      return
    }
    if (url.pathname.endsWith("/sections")) {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          data: [
            {
              id: sectionId,
              program_id: "950e8400-e29b-41d4-a716-446655440020",
              program_code: "BSIT",
              major_code: "WMAD",
              section_code: "3A",
              year_level: "3rd Year",
              academic_year_id: yearId,
              academic_year: "2026-2027",
              enrolled: 1,
            },
          ],
          count: 1,
        }),
      })
      return
    }
    await route.continue()
  })
  await page.route("**/api/v1/academic-programs**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        data: [
          {
            id: "950e8400-e29b-41d4-a716-446655440020",
            program_code: "BSIT",
            program_name: "Bachelor of Science in Information Technology",
          },
        ],
        count: 1,
      }),
    })
  })
  await page.route("**/api/v1/attendees**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        data: [{ id: attendeeId, person_id: personId }],
        count: 1,
      }),
    })
  })
  await page.route("**/api/v1/attendee-credentials**", async (route) => {
    credentialAttempts += 1
    if (credentialAttempts === 1) {
      await route.fulfill({
        status: 500,
        contentType: "application/json",
        body: JSON.stringify({
          detail: "Temporary credential service failure",
        }),
      })
      return
    }
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ data: [], count: 0 }),
    })
  })

  await page.route(
    `**/api/v1/academic-sections/${sectionId}`,
    async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          id: sectionId,
          section_name: "BSIT 3A",
          section_code: "3A",
          program_id: "950e8400-e29b-41d4-a716-446655440020",
          year_level: "3rd Year",
          academic_year: "2026-2027",
          academic_year_id: yearId,
        }),
      })
    },
  )
  await page.route("**/api/v1/students**", async (route) => {
    const url = new URL(route.request().url())
    if (url.searchParams.get("section_id") !== sectionId) {
      await route.continue()
      return
    }
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        data: [
          {
            id: studentId,
            person_id: personId,
            student_number: "CRED-001",
            person_name: "Credential Test",
            academic_status: "regular",
            section_id: sectionId,
          },
        ],
        count: 1,
      }),
    })
  })

  await page.goto(`/sections/${sectionId}/students`)
  await page.getByTitle("Edit student").first().click()
  await expect(
    page
      .getByRole("dialog")
      .last()
      .getByText("Credentials", { exact: true })
      .first(),
  ).toBeVisible()
  await page.getByRole("button", { name: "Credentials", exact: true }).click()

  await expect(
    page.getByRole("dialog").last().getByText("Manage Credentials"),
  ).toBeVisible()
  await expect.poll(() => credentialAttempts).toBe(1)
  const credentialsDialog = page.getByRole("dialog").last()
  await expect(
    page.getByText("Unable to load credentials.", { exact: true }),
  ).toBeVisible()
  await expect(
    page.getByText("No Card UID registered yet.", { exact: false }),
  ).toHaveCount(0)

  await credentialsDialog
    .getByRole("button", { name: "Retry credentials" })
    .click()
  await expect(
    credentialsDialog.getByText("No Card UID registered yet."),
  ).toBeVisible()
  expect(credentialAttempts).toBe(2)
})
