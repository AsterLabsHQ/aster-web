import { expect, type Locator, type Page } from '@playwright/test'
import type {
  components,
  operations,
} from '../../packages/transport/src/contract'
import { timeOverview } from './my-time'
import { serveApplications } from './organization-server'
import { member, sessionPath } from './session'
import { people, workloadPages } from './workload'

const first = { timeout: 20_000 }
const button = (scope: Page | Locator, name: string) =>
  scope.getByRole('button', { name, exact: true })
const menuItem = (page: Page, name: string) =>
  page.getByRole('menuitem', { name, exact: true })
const editor = (page: Page) =>
  page.getByRole('dialog', { name: 'Working hours for Maya Patel' })
const source = (page: Page) =>
  editor(page).getByRole('combobox', { name: 'Usual working day' })
const holiday = { startDate: '2026-12-24', endDate: '2026-12-24', minutes: 0 }
const extra = { startDate: '2026-12-25', endDate: '2026-12-25', minutes: 0 }
type Replacement =
  operations['replaceMemberWorkTime']['requestBody']['content']['application/json']
type Hours = components['schemas']['MemberWorkTime']

async function serveHours(page: Page, conflict: boolean) {
  await page.clock.setFixedTime('2026-12-23T10:00:00')
  await page.route(sessionPath, (route) =>
    route.fulfill({ json: { ...member, tenantAdmin: true } }),
  )
  const self = {
    id: member.memberId,
    kind: 'human',
    name: member.name,
    active: true,
    status: 'active',
    tenantRole: 'admin',
    login: member.login,
    loginActivated: true,
    lastLoginAt: null,
  }
  const inactive = {
    ...self,
    id: 'liam',
    name: 'Liam Chen',
    login: 'liam.chen',
    active: false,
    status: 'suspended',
    tenantRole: 'member',
  }
  await page.route('/open/v1/tenant/members', (route) =>
    route.fulfill({ json: { items: [self, inactive] } }),
  )
  await page.route('/open/v1/tenant/work-calendar', (route) =>
    route.fulfill({
      json: {
        revision: 4,
        workingWeekdays: [1, 2, 3, 4, 5],
        standardDailyMinutes: 480,
        canEdit: true,
      },
    }),
  )
  let current: Hours = {
    memberId: member.memberId,
    revision: 7,
    dailyMinutes: conflict ? 450 : 360,
    absences: [holiday],
  }
  let offline = false
  const writes: Replacement[] = []
  await page.route('/open/v1/tenant/members/maya/work-time', async (route) => {
    const request = route.request()
    if (request.method() === 'GET') {
      if (offline) {
        offline = false
        return route.abort()
      }
      return route.fulfill({ json: current })
    }
    expect(request.method()).toBe('PUT')
    expect(request.headers()['x-csrf-token']).toBe(member.csrfToken)
    expect(request.headers()['idempotency-key']).toBeUndefined()
    const body = request.postDataJSON() as Replacement
    writes.push(body)
    if (conflict && writes.length === 1) {
      current = {
        ...current,
        revision: 8,
        dailyMinutes: 420,
        absences: [holiday, extra],
      }
      offline = true
      return route.fulfill({
        status: 409,
        json: {
          code: 'stale_member_work_time_revision',
          message: 'Server detail',
        },
      })
    }
    const { expectedRevision, ...values } = body
    expect(expectedRevision).toBe(current.revision)
    current = {
      memberId: member.memberId,
      revision: current.revision + 1,
      ...values,
    }
    await route.fulfill({ json: current })
  })
  return { writes, saved: () => current }
}

async function conflict(page: Page) {
  const { writes, saved } = await serveHours(page, true)
  await page.route('/open/v1/my-work/time-entries*', (route) => {
    const overview = timeOverview('2026-12-20', '2026-12-26', [])
    const available =
      saved().revision === 9
        ? [0, 375, 135, 375, 0, 0, 0]
        : [0, 450, 450, 450, 0, 450, 0]
    return route.fulfill({
      json: {
        ...overview,
        totalAvailableMinutes: available.reduce((sum, value) => sum + value, 0),
        days: overview.days.map((day, i) => ({
          ...day,
          availableMinutes: available[i],
        })),
        items: [],
      },
    })
  })
  await page.goto('/my-work/time', { waitUntil: 'commit' })
  const numbers = page.getByRole('region', { name: 'Work time in numbers' })
  await expect(numbers).toContainText('Available30h', first)
  await page
    .getByRole('navigation', { name: 'Main' })
    .getByRole('link', { name: 'Members' })
    .click()
  await button(page, 'Actions for Liam Chen').click()
  await expect(menuItem(page, 'Activate')).toBeVisible()
  await expect(menuItem(page, 'Working hours')).toHaveCount(0)
  await page.keyboard.press('Escape')
  const opener = button(page, 'Actions for Maya Patel')
  await opener.click()
  await menuItem(page, 'Working hours').press('Enter')
  const form = editor(page)
  await expect(source(page)).toBeFocused()
  await expect(source(page)).toBeInViewport()
  const daily = form.getByRole('textbox', { name: 'Hours per working day' })
  await expect(daily).toHaveValue('7:30')
  await daily.fill('6:15')
  await button(form, 'Add time away').press('Enter')
  const range = form.getByRole('button', { name: /^Dates away/ })
  await expect(range).toBeFocused()
  await range.press('Enter')
  const start = page.getByRole('textbox', { name: 'Start' })
  await start.fill('2026-12-22')
  await start.press('Enter')
  const left = form.getByRole('textbox', {
    name: 'Hours still available each working day',
  })
  await left.fill('6:16')
  await button(form, 'Save').click()
  await expect(left).toBeFocused()
  await expect(left).toHaveAccessibleDescription(/6:15/)
  expect(writes).toEqual([])
  await left.fill('2:15')
  await button(form, 'Save').click()
  const partial = {
    startDate: '2026-12-22',
    endDate: '2026-12-22',
    minutes: 135,
  }
  await expect(form).toContainText('the current settings couldn’t load')
  await expect(button(form, 'Save')).toBeDisabled()
  await expect(left).toHaveValue('2:15')
  await button(form, 'Try again').click()
  await expect(form).toContainText('Someone else changed these hours')
  await expect(
    form.getByRole('group', { name: 'Currently saved' }),
  ).toContainText('7:00')
  await expect(daily).toHaveValue('6:15')
  await expect(form).toContainText('2:15 available')
  expect(writes).toEqual([
    { expectedRevision: 7, dailyMinutes: 375, absences: [partial, holiday] },
  ])
  await button(form, 'Save changes').click()
  await expect(opener).toBeFocused()
  await expect(opener).toBeInViewport()
  expect(writes.at(1)).toEqual({
    expectedRevision: 8,
    dailyMinutes: 375,
    absences: [partial, holiday, extra],
  })
  await page.goBack()
  await expect(numbers).toContainText('Available14h 45m')
}

async function reset(page: Page) {
  await serveApplications(page, 'installed')
  const { writes, saved } = await serveHours(page, false)
  await page.route('/open/v1/spaces/design/members', (route) =>
    route.fulfill({ json: { items: people } }),
  )
  await page.route(
    '/open/v1/spaces/design/workload-timeline:query',
    (route) => {
      const { dateRange } = route.request().postDataJSON() as {
        dateRange: { startDate: string; endDate: string }
      }
      const { days } = timeOverview(dateRange.startDate, dateRange.endDate, [])
      const plan = workloadPages.at(0)
      if (!plan) throw Error('Expected a schedule')
      return route.fulfill({
        json: {
          dateRange,
          calendarRevision: 4,
          days: days.map(({ workDate, working, standardMinutes }) => ({
            date: workDate,
            working,
            availableMinutes: standardMinutes,
          })),
          members: [
            {
              ...plan.members[0],
              allocatedMinutes: '420',
              dailyMinutes: days.map(({ workDate }) =>
                workDate === '2026-12-22' ? 420 : 0,
              ),
              availableMinutes: days.map(({ standardMinutes, working }) =>
                working ? (saved().dailyMinutes ?? standardMinutes) : 0,
              ),
            },
          ],
          items: plan.items,
        },
      })
    },
  )
  await page.goto('/s/design/schedule', { waitUntil: 'commit' })
  await expect(
    button(page, '2 scheduled 7h 1 day over 1 unscheduled'),
  ).toBeVisible(first)
  await button(
    page.getByRole('navigation', { name: 'Main' }),
    member.name,
  ).click()
  await menuItem(page, 'Organization').click()
  await page.getByRole('link', { name: 'Working hours' }).click()
  await page.getByRole('combobox', { name: 'Member', exact: true }).click()
  await expect(page.getByRole('option', { name: 'Liam Chen' })).toHaveCount(0)
  await page.getByRole('option', { name: member.name }).click()
  const opener = button(page, 'Edit working hours')
  await opener.click()
  await source(page).click()
  await page
    .getByRole('option', { name: /Organization calendar.*8:00/ })
    .click()
  const form = editor(page)
  await button(form, 'Actions for 2026-12-24').click()
  await menuItem(page, 'Remove').click()
  await expect(form).toContainText('No time away')
  await button(form, 'Save').click()
  await expect(opener).toBeFocused()
  expect(writes).toEqual([{ expectedRevision: 7, absences: [] }])
  await page.goBack()
  await expect(page).toHaveURL('/organization')
  await page.goBack()
  await expect(button(page, '2 scheduled 7h 1 unscheduled')).toBeVisible()
}

export const memberHoursFlows = [
  [
    'working hours keep absences and edits through a conflict',
    'admin',
    conflict,
  ],
  [
    'working hours use the calendar again after an explicit reset',
    'admin',
    reset,
  ],
] as const
