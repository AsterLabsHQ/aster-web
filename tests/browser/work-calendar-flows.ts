import { expect, type Locator, type Page } from '@playwright/test'
import type {
  CalendarInput,
  PreviewRequest,
  Published,
} from '../../domains/organization/src/work-calendar/api'
import { serveApplications } from './organization-server'
import { member } from './session'

const path = '/open/v1/tenant/work-calendar'
const url = '/organization?section=work-calendar'
const button = (scope: Page | Locator, name: string | RegExp) =>
  scope.getByRole('button', { name, exact: typeof name === 'string' })
const first = { timeout: 20_000 }
const holiday = { date: '2026-12-25', working: false, name: 'Winter break' }
const dayOff = { date: '2026-12-23', working: false }
const extra = { ...dayOff, working: true, repeatEveryDays: 7 }
const december = {
  region: 'CN',
  year: 2026,
  revision: 2,
  updatedAt: '2026-11-01T12:00:00Z',
}
const weekdays = [1, 2, 3, 4, 5]
const hours = (page: Page) =>
  page.getByRole('textbox', { name: /^Standard day/ })
const limit = (page: Page) =>
  page.getByRole('textbox', { name: /^Daily time limit/ })

function preview({ startDate, endDate, calendar }: PreviewRequest) {
  const missing = startDate === '2027-01-01'
  const month = missing ? '2027-01-' : '2026-12-'
  expect([startDate, endDate]).toEqual([month + '01', month + '31'])
  const region = calendar.holidayRegion
  const days = Array.from({ length: 31 }, (_, i) => {
    const date = month + String(i + 1).padStart(2, '0')
    if (region && date === holiday.date)
      return {
        date,
        working: false,
        source: 'holiday',
        holidayName: holiday.name,
      }
    const matching = calendar.rules.find(
      (rule) =>
        rule.date === date ||
        (rule.repeatEveryDays === 7 && date === '2026-12-30'),
    )
    if (matching) return { date, working: matching.working, source: 'rule' }
    return {
      date,
      working: calendar.workingWeekdays.includes(
        new Date(date).getUTCDay() || 7,
      ),
      source: 'weekday',
    }
  })
  return {
    revision: calendar.revision,
    ...(region && { holidayRegion: region }),
    ...(missing && { holidayDataMissing: true, missingHolidayYears: [2027] }),
    days,
  }
}

async function serveCalendar(page: Page, conflict: boolean) {
  await page.clock.setFixedTime('2026-12-23T10:00:00')
  await serveApplications(page, 'installed')
  const writes: CalendarInput[] = []
  const previews: PreviewRequest[] = []
  let current: Published = {
    revision: 0,
    workingWeekdays: weekdays,
    standardDailyMinutes: 480,
    dailyWorkTimeLimitMinutes: 600,
    canEdit: true,
    rules: [dayOff],
    ...(conflict && { holidayRegion: 'CN' }),
  }
  await page.route('/open/v1/holiday-calendars', (route) =>
    route.fulfill({
      json: { calendars: [{ ...december, dayCount: 1 }] },
    }),
  )
  await page.route('/open/v1/holiday-calendars/CN/2026', (route) =>
    route.fulfill({
      json: { ...december, days: [holiday] },
    }),
  )
  await page.route(path + ':preview', (route) => {
    const request = route.request()
    expect(request.method()).toBe('POST')
    const body = request.postDataJSON() as PreviewRequest
    previews.push(body)
    return route.fulfill({ json: preview(body) })
  })
  await page.route(path, (route) => {
    const request = route.request()
    if (request.method() === 'GET') return route.fulfill({ json: current })
    expect(request.method()).toBe('PUT')
    expect(request.headers()['x-csrf-token']).toBe(member.csrfToken)
    expect(request.headers()['idempotency-key']).toBeUndefined()
    const body = request.postDataJSON() as CalendarInput
    writes.push(body)
    if (conflict && writes.length === 1) {
      current = {
        ...current,
        revision: 4,
        workingWeekdays: [...weekdays, 7],
        standardDailyMinutes: 420,
        dailyWorkTimeLimitMinutes: 540,
        rules: [extra],
      }
      return route.fulfill({
        status: 409,
        json: {
          code: 'stale_work_calendar_revision',
          message: 'Server detail',
        },
      })
    }
    const cap =
      body.dailyWorkTimeLimitMinutes ?? current.dailyWorkTimeLimitMinutes
    current = {
      workingWeekdays: body.workingWeekdays,
      revision: body.revision + 1,
      rules: body.rules,
      holidayRegion: body.holidayRegion,
      standardDailyMinutes:
        body.standardDailyMinutes ?? current.standardDailyMinutes,
      ...(cap !== undefined && cap > 0 && { dailyWorkTimeLimitMinutes: cap }),
      canEdit: true,
    }
    return route.fulfill({ json: current })
  })
  return { writes, previews }
}

async function order(page: Page) {
  const { writes, previews } = await serveCalendar(page, false)
  await page.goto('/organization', { waitUntil: 'commit' })
  await page.getByRole('link', { name: 'Work calendar' }).click(first)
  await expect(page).toHaveURL(url)
  const grid = page.getByRole('grid', { name: 'December 2026' })
  await expect(button(grid, /December 23.*Rule · Off/)).toBeVisible()
  await expect(button(grid, /December 26.*Weekend/)).toBeVisible()
  await page.getByRole('combobox', { name: 'Holiday region' }).click()
  await page.getByRole('option', { name: 'China' }).click()
  const winterBreak = button(grid, /December 25.*Holiday · Off.*Winter break/)
  await winterBreak.click()
  await winterBreak.press('ArrowRight')
  const weekend = button(grid, /December 26.*Weekend/)
  await expect(weekend).toBeFocused()
  await expect(weekend).toBeInViewport()
  await weekend.press('ArrowLeft')
  await expect(winterBreak).toBeFocused()
  await expect(winterBreak).toBeInViewport()
  await expect(
    page.getByRole('list', { name: 'Regional dates before your rules' }),
  ).toContainText('Winter break')
  const add = button(page, 'Add rule')
  await add.press('Enter')
  const dialog = page.getByRole('dialog', { name: 'Add rule' })
  const date = button(dialog, /First date.*2026-12-23/)
  await expect(date).toBeFocused()
  await expect(date).toBeInViewport()
  await dialog.getByRole('radio', { name: 'Working day' }).check()
  const repeat = dialog.getByRole('textbox', { name: 'Repeat every (days)' })
  await repeat.fill('367')
  await button(dialog, 'Add').click()
  await expect(repeat).toBeFocused()
  await expect(repeat).toHaveAccessibleDescription(/1 to 366/)
  await repeat.fill('7')
  await button(dialog, 'Add').click()
  await expect(add).toBeFocused()
  await expect(button(grid, /December 23.*Rule · Off/)).toBeVisible()
  const move = button(page, /^Move 2026-12-23 · Working day/)
  await move.press('ArrowUp')
  await expect(move).toBeFocused()
  await expect(move).toBeInViewport()
  await expect(button(grid, /December 23.*Rule · Working/)).toBeVisible()
  await page.getByRole('checkbox', { name: 'Saturday' }).check()
  await hours(page).fill('7:45')
  await limit(page).fill('0:00')
  const expected = {
    workingWeekdays: [...weekdays, 6],
    standardDailyMinutes: 465,
    dailyWorkTimeLimitMinutes: 0,
    holidayRegion: 'CN',
    revision: 0,
    rules: [extra, dayOff],
  }
  await expect.poll(() => previews.at(-1)?.calendar).toEqual(expected)
  expect(writes).toEqual([])
  await button(page, 'Save').click()
  await expect(button(page, 'Calendar saved')).toBeDisabled()
  expect(writes).toEqual([expected])
  await expect(limit(page)).toHaveValue('0:00')
}

async function conflict(page: Page) {
  const { writes } = await serveCalendar(page, true)
  await page.goto(url, { waitUntil: 'commit' })
  await button(page, 'Next month').click(first)
  await expect(
    page.getByText(/No regional holiday data for 2027/),
  ).toBeVisible()
  await hours(page).fill('7:15')
  await button(page, 'Save').click()
  await expect(page.getByText(/Someone else saved changes/)).toBeVisible()
  const saved = page.getByRole('group', { name: 'Currently saved' })
  await expect(saved).toContainText('Standard day 7:00')
  await expect(saved).toContainText('Working day, every 7 days')
  await expect(hours(page)).toHaveValue('7:15')
  await expect(limit(page)).toHaveValue('9:00')
  await expect(page.getByRole('checkbox', { name: 'Sunday' })).toBeChecked()
  const initial = {
    revision: 0,
    workingWeekdays: weekdays,
    holidayRegion: 'CN',
    rules: [dayOff],
    standardDailyMinutes: 435,
  }
  expect(writes).toEqual([initial])
  await button(page, 'Save changes').click()
  await expect(button(page, 'Calendar saved')).toBeDisabled()
  expect(writes).toEqual([
    initial,
    {
      ...initial,
      revision: 4,
      workingWeekdays: [...weekdays, 7],
      rules: [extra],
    },
  ])
  await expect(page.getByText(/Someone else saved changes/)).toHaveCount(0)
}

export const workCalendarFlows = [
  [
    'work calendar previews named holidays and ordered exceptions before saving',
    'admin',
    order,
  ],
  [
    'work calendar keeps edits through a conflict and explains missing holiday years',
    'admin',
    conflict,
  ],
] as const
