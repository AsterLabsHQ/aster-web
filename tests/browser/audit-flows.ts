import { expect, type Locator, type Page } from '@playwright/test'
import { spaces } from './session'
import { people } from './workload'

type AuditEntry = {
  id: string
  type: string
  occurredAt: string
  actor: {
    kind: 'member' | 'system' | 'cross_space'
    memberId?: string
    name?: string
  }
  resource?: { type: string; id: string; name?: string }
  details?: Record<string, unknown>
}

const firstPage = { timeout: 20_000 }
const button = (scope: Page | Locator, name: string) =>
  scope.getByRole('button', { name, exact: true })
const details = (scope: Locator) =>
  scope.getByRole('button', { name: /^Details of / })

// The browsers of the tests live in UTC, wherever this computer is.
function daysAgo(days: number, hour: number, minute = 0) {
  const now = new Date()
  return new Date(
    Date.UTC(
      now.getUTCFullYear(),
      now.getUTCMonth(),
      now.getUTCDate() - days,
      hour,
      minute,
    ),
  ).toISOString()
}

async function serveAudit(
  page: Page,
  options: {
    entries: AuditEntry[]
    pageSize?: number
    failDetailOnce?: string
  },
) {
  const pageSize = options.pageSize ?? 20
  let failOnce = options.failDetailOnce
  const queries: {
    path: string
    params: Record<string, string>
  }[] = []

  await page.route('/open/v1/spaces/design/settings', (route) =>
    route.fulfill({
      json: {
        spaceId: 'design',
        name: 'Design',
        iconKey: 'shapes',
        baseTimeZone: 'UTC',
        showLateNodes: false,
        revision: 1,
      },
    }),
  )
  await page.route('/open/v1/spaces/design/members', (route) =>
    route.fulfill({ json: { items: people } }),
  )
  await page.route(
    /\/open\/v1\/spaces\/[^/]+\/audit(?:\/[^/?]+)?(?:\?|$)/,
    (route) => {
      const url = new URL(route.request().url())
      const parts = url.pathname.split('/')
      const eventId = parts[6]
      queries.push({
        path: url.pathname,
        params: Object.fromEntries(url.searchParams.entries()),
      })
      if (eventId !== undefined) {
        if (failOnce === eventId) {
          failOnce = undefined
          return route.fulfill({
            status: 503,
            json: { code: 'unavailable', message: 'unavailable' },
          })
        }
        const found = options.entries.find((entry) => entry.id === eventId)
        if (!found)
          return route.fulfill({
            status: 404,
            json: { code: 'not_found', message: 'not_found' },
          })
        const { details = {}, ...summary } = found
        return route.fulfill({ json: { ...summary, details } })
      }
      const actorMemberId = url.searchParams.get('actorMemberId')
      const eventType = url.searchParams.get('eventType')
      const from = url.searchParams.get('from')
      const to = url.searchParams.get('to')
      const cursor = url.searchParams.get('cursor')
      let filtered = options.entries.filter((entry) => {
        if (
          actorMemberId !== null &&
          (entry.actor.kind !== 'member' ||
            entry.actor.memberId !== actorMemberId)
        )
          return false
        if (eventType !== null && entry.type !== eventType) return false
        const at = Date.parse(entry.occurredAt)
        if (from !== null && at < Date.parse(from)) return false
        if (to !== null && at >= Date.parse(to)) return false
        return true
      })
      if (cursor !== null) {
        const start = filtered.findIndex((entry) => entry.id === cursor)
        filtered = start === -1 ? [] : filtered.slice(start + 1)
      }
      const slice = filtered.slice(0, pageSize)
      const last = slice.at(-1)
      const items = slice.map(({ details: _details, ...summary }) => summary)
      return route.fulfill({
        json:
          filtered.length > pageSize && last
            ? { items, nextCursor: last.id }
            : { items },
      })
    },
  )
  return { queries }
}

async function readAndExpandAudit(page: Page) {
  const entries: AuditEntry[] = [
    {
      id: 'e1',
      type: 'space.membership_updated',
      occurredAt: daysAgo(0, 14, 30),
      actor: { kind: 'member', memberId: 'maya', name: 'Maya Patel' },
      resource: { type: 'space_member', id: 'liam', name: 'Liam Lee' },
      details: {
        memberId: 'liam',
        action: 'role_changed',
        previousRole: 'member',
        role: 'admin',
      },
    },
    {
      id: 'e2',
      type: 'space.system_department_grants_updated',
      occurredAt: daysAgo(1, 11, 15),
      actor: { kind: 'system' },
    },
    {
      id: 'e4',
      type: 'space.membership_updated',
      occurredAt: daysAgo(4, 11, 0),
      actor: { kind: 'member', memberId: 'maya', name: 'Maya Patel' },
      resource: { type: 'space_member', id: 'liam' },
      details: {
        memberId: 'liam',
        action: 'added',
        previousRole: '',
        role: 'member',
      },
    },
    {
      id: 'e5',
      type: 'space.settings_updated',
      occurredAt: daysAgo(4, 10, 0),
      actor: { kind: 'member', memberId: 'maya', name: 'Maya Patel' },
      resource: { type: 'space_settings', id: 'design' },
      details: {
        changedFields: ['name', 'showLateNodes'],
        before: { name: 'Drawing', baseTimeZone: 'UTC', showLateNodes: false },
        after: { name: 'Design', baseTimeZone: 'UTC', showLateNodes: true },
      },
    },
    {
      id: 'e3',
      type: 'space.deleted',
      occurredAt: daysAgo(5, 9, 0),
      actor: { kind: 'cross_space' },
    },
  ]
  await serveAudit(page, {
    entries,
    pageSize: 2,
    failDetailOnce: 'e1',
  })

  await page.goto('/s/design/settings', { waitUntil: 'commit' })
  const main = page.getByRole('main')
  await button(main, 'Open audit log').click(firstPage)
  await expect(page).toHaveURL('/s/design/audit')
  await expect(page.getByRole('heading', { level: 1 })).toHaveAccessibleName(
    'Audit log of Design',
    firstPage,
  )

  // Day-grouped lists: Today and Yesterday appear on the first page.
  const todayList = main.getByRole('list', { name: 'Today' })
  const yesterdayList = main.getByRole('list', { name: 'Yesterday' })
  await expect(todayList.getByRole('listitem')).toHaveCount(1)
  await expect(todayList).toContainText('Updated space membership')
  await expect(todayList).toContainText('Maya Patel')
  await expect(yesterdayList.getByRole('listitem')).toHaveCount(1)
  await expect(yesterdayList).toContainText('Updated department access')
  await expect(yesterdayList).toContainText('System')
  await expect(details(yesterdayList)).toHaveCount(0)

  // Load the next page to reveal an older day group.
  const more = button(main, 'Load more')
  await more.press('Enter')
  await expect(more).toBeFocused()
  await expect(more).toBeEnabled()
  await more.press('Enter')
  await expect(more).toHaveCount(0)
  await expect(main.getByText('That’s everything')).toBeFocused()
  await expect(main).toContainText('Moved the space to the recycle bin')
  await expect(main).toContainText('Member from another space')

  // Expand membership detail: first attempt fails, retry succeeds.
  const toggle = details(todayList)
  await expect(toggle).toHaveAccessibleName(
    /^Details of Updated space membership · Liam Lee, /,
  )
  await expect(toggle).toHaveAttribute('aria-expanded', 'false')
  await toggle.click()
  await expect(toggle).toHaveAttribute('aria-expanded', 'true')
  await expect(todayList).toContainText('Couldn’t load details')

  await button(todayList, 'Try again').click()
  await expect(
    todayList.getByRole('definition').filter({ hasText: 'Liam Lee' }),
  ).toBeVisible()
  await expect(todayList).toContainText('Member → Administrator')

  await toggle.click()
  await expect(toggle).toHaveAttribute('aria-expanded', 'false')

  // A new member had no role before.
  const added = main
    .getByRole('listitem')
    .filter({ hasText: 'Updated space membership' })
    .last()
  await expect(added).toContainText('Liam Chen')
  await details(added).click()
  await expect(added).toContainText('Added')

  // Only what changed, with the values before and after.
  const settings = main
    .getByRole('listitem')
    .filter({ hasText: 'Updated space settings' })
  await details(settings).click()
  await expect(settings).toContainText('Drawing → Design')
  await expect(settings).toContainText('No → Yes')
  await expect(settings).not.toContainText('UTC')
}

async function filterAndClearAudit(page: Page) {
  const entries: AuditEntry[] = [
    {
      id: 'e1',
      type: 'space.membership_updated',
      occurredAt: '2026-12-20T12:00:00Z',
      actor: { kind: 'member', memberId: 'maya', name: 'Maya Patel' },
    },
    {
      id: 'e2',
      type: 'space.settings_updated',
      occurredAt: '2026-12-10T12:00:00Z',
      actor: { kind: 'member', memberId: 'liam', name: 'Liam Chen' },
    },
  ]
  const { queries } = await serveAudit(page, { entries })

  await page.goto('/s/design/audit', { waitUntil: 'commit' })
  const main = page.getByRole('main')
  await expect(main).toContainText('Updated space membership', firstPage)

  // Actor filter
  await main.getByRole('combobox', { name: 'Actor' }).click()
  await page.getByRole('option', { name: 'Maya Patel' }).click()
  await expect(page.getByRole('option')).toHaveCount(0)
  await expect
    .poll(() => queries.some((q) => q.params.actorMemberId === 'maya'))
    .toBe(true)

  // Action type filter
  await main.getByRole('combobox', { name: 'Action' }).click()
  await page.getByRole('option', { name: 'Updated space settings' }).click()
  await expect(page.getByRole('option')).toHaveCount(0)
  await expect
    .poll(() =>
      queries.some(
        (q) =>
          q.params.actorMemberId === 'maya' &&
          q.params.eventType === 'space.settings_updated',
      ),
    )
    .toBe(true)

  // Date range filter
  await main.getByRole('button', { name: /Date range/ }).click()
  await page.getByRole('textbox', { name: 'Start' }).fill('2026-12-20')
  const endInput = page.getByRole('textbox', { name: 'End' })
  await endInput.fill('2026-12-21')
  await endInput.press('Enter')

  const expectedBounds = await page.evaluate(() => ({
    from: new Date(2026, 11, 20, 0, 0, 0, 0).toISOString(),
    to: new Date(2026, 11, 22, 0, 0, 0, 0).toISOString(),
  }))
  await expect
    .poll(() =>
      queries.some(
        (q) =>
          q.params.actorMemberId === 'maya' &&
          q.params.eventType === 'space.settings_updated' &&
          q.params.from === expectedBounds.from &&
          q.params.to === expectedBounds.to,
      ),
    )
    .toBe(true)

  // Empty filtered state offers Clear filters and restores the list.
  await expect(main).toContainText('No matching entries')
  await button(main, 'Clear filters').press('Enter')
  await expect(main.getByRole('combobox', { name: 'Actor' })).toBeFocused()
  await expect(main).toContainText('Updated space membership')
  await expect(main).toContainText('Updated space settings')
  const latest = queries.at(-1)
  expect(latest?.params).toEqual({ limit: '20' })
}

async function losesAuditAccess(page: Page) {
  const entries: AuditEntry[] = [
    {
      id: 'e1',
      type: 'space.membership_updated',
      occurredAt: daysAgo(0, 0, 1),
      actor: { kind: 'member', memberId: 'maya', name: 'Maya Patel' },
      resource: { type: 'space_member', id: 'liam' },
      details: { memberId: 'liam', action: 'added', role: 'member' },
    },
  ]
  await serveAudit(page, { entries })
  let withoutPeople = true
  await page.route('/open/v1/spaces/design/members', (route) =>
    withoutPeople
      ? route.fulfill({
          status: 503,
          json: { code: 'unavailable', message: '' },
        })
      : route.fulfill({ json: { items: people } }),
  )
  await page.goto('/s/design/audit', { waitUntil: 'commit' })
  const main = page.getByRole('main')
  await expect(main).toContainText('Updated space membership', firstPage)

  // Without the members nobody is called unknown, and trying again brings the names.
  const row = main.getByRole('listitem')
  await details(row).click()
  await expect(row).toContainText('Couldn’t load details', firstPage)
  await expect(row).not.toContainText('Unknown member')
  withoutPeople = false
  await button(row, 'Try again').click()
  await expect(row).toContainText('Liam Chen')

  // Somebody takes the rights away while the page is open.
  await page.route(/\/spaces\/design\/audit(?:\/[^/?]+)?(?:\?|$)/, (route) =>
    route.fulfill({ status: 403, json: { code: 'forbidden', message: '' } }),
  )
  await page.route('/open/v1/spaces', (route) =>
    route.fulfill({
      json: { items: spaces.map((space) => ({ ...space, role: 'member' })) },
    }),
  )
  await main.getByRole('combobox', { name: 'Action' }).click()
  await page.getByRole('option', { name: 'Updated space settings' }).click()
  await expect(main).toContainText(
    'Only space administrators can view the audit log',
  )
  await expect(main.getByRole('listitem')).toHaveCount(0)
  await expect(main.getByRole('combobox')).toHaveCount(0)
}

async function nonAdminAuditAccess(page: Page) {
  const { queries } = await serveAudit(page, { entries: [] })
  await page.goto('/s/studio/audit', { waitUntil: 'commit' })
  const main = page.getByRole('main')
  await expect(page.getByRole('heading', { level: 1 })).toHaveAccessibleName(
    'Audit log of Studio',
    firstPage,
  )
  await expect(main).toContainText(
    'Only space administrators can view the audit log',
  )
  await expect(main.getByRole('combobox')).toHaveCount(0)
  expect(queries).toEqual([])
}

export const auditFlows = [
  [
    'a space audit log goes away with the rights to it',
    'admin',
    losesAuditAccess,
  ],
  [
    'a space administrator reads the audit log and opens event details',
    'admin',
    readAndExpandAudit,
  ],
  [
    'audit filters send exact query parameters and clear empty results',
    'admin',
    filterAndClearAudit,
  ],
  [
    'non-administrators cannot view a space audit log',
    'admin',
    nonAdminAuditAccess,
  ],
] as const
