import { expect, type Locator, type Page } from '@playwright/test'
import { recordId, recordPath, serveRecord } from './records'
import { member, modules, projects, relations, types } from './session'

type StoredEntry = {
  id: string
  projectId: string
  recordId: string
  memberId: string
  workDate: string
  minutes: number
  description?: string
  nodeId?: string
  revision: number
  createdAt: string
  updatedAt: string
}

const firstPage = { timeout: 20_000 }
const button = (scope: Page | Locator, name: string | RegExp) =>
  scope.getByRole('button', { name, exact: typeof name === 'string' })
const tab = (page: Page, name: string) => page.getByRole('tab', { name })

async function serveWorkTime(
  page: Page,
  options: {
    entries?: StoredEntry[]
    teamOtherMinutes?: number
    teamWorkTime?: boolean
    summaryForbidden?: boolean
    summaryFailures?: number
    workTimeTracking?: 'disabled' | 'work_item' | 'node' | 'all'
    role?: string
  } = {},
) {
  await serveRecord(page)
  const [apollo] = projects
  const storyTypes = types.map((one) =>
    one.id === 'story'
      ? {
          ...one,
          ...(options.workTimeTracking !== undefined && {
            workTimeTracking: options.workTimeTracking,
          }),
          ...(options.teamWorkTime === true && {
            actionPolicy: { teamWorkTime: { projectEditors: true } },
          }),
        }
      : one,
  )
  await page.route('/open/v1/projects/apollo/workspace', (route) =>
    route.fulfill({
      json: {
        project: apollo,
        role: options.role ?? 'editor',
        types: storyTypes,
        modules,
        relations,
      },
    }),
  )

  let entries: StoredEntry[] = (options.entries ?? []).map((one) => ({
    ...one,
  }))
  const otherMinutes = options.teamOtherMinutes ?? 0
  const keys: (string | undefined)[] = []
  const refusals: { status: number; code: string }[] = []
  let seq = 10

  const base = `/open/v1/projects/apollo/records/${recordId}/time-entries`

  let summaryFailures = options.summaryFailures ?? 0
  await page.route(base + '/summary*', async (route) => {
    if (summaryFailures > 0) {
      summaryFailures--
      await route.fulfill({
        status: 400,
        json: { code: 'invalid', message: '' },
      })
      return
    }
    if (options.summaryForbidden === true || options.teamWorkTime !== true) {
      await route.fulfill({
        status: 403,
        json: { code: 'work_time_summary_forbidden', message: '' },
      })
      return
    }
    const myMinutes = entries.reduce((sum, one) => sum + one.minutes, 0)
    const groups = [
      ...(myMinutes > 0
        ? [
            {
              memberId: member.memberId,
              totalMinutes: myMinutes,
              entryCount: entries.length,
            },
          ]
        : []),
      ...(otherMinutes > 0
        ? [{ memberId: 'liam', totalMinutes: otherMinutes, entryCount: 1 }]
        : []),
    ]
    await route.fulfill({
      json: {
        projectId: 'apollo',
        recordId,
        totalMinutes: myMinutes + otherMinutes,
        entryCount: entries.length + (otherMinutes > 0 ? 1 : 0),
        groups,
      },
    })
  })

  const entriesPath = (url: URL) => url.pathname.startsWith(base)
  await page.route(entriesPath, async (route) => {
    const request = route.request()
    const url = new URL(request.url())
    if (url.pathname.endsWith('/summary')) {
      await route.fallback()
      return
    }
    if (url.pathname === base) {
      if (request.method() === 'GET') {
        const sorted = [...entries].sort(
          (a, b) =>
            b.workDate.localeCompare(a.workDate) || b.id.localeCompare(a.id),
        )
        await route.fulfill({ json: { items: sorted } })
        return
      }
      expect(request.headers()['x-csrf-token']).toBe(member.csrfToken)
      keys.push(request.headers()['idempotency-key'])
      const refusal = refusals.shift()
      if (refusal) {
        await route.fulfill({
          status: refusal.status,
          json: { code: refusal.code, message: '' },
        })
        return
      }
      const body = request.postDataJSON() as {
        workDate: string
        minutes: number
        description?: string
      }
      seq += 1
      const id = `01981f3e-0000-7d3a-9c41-${String(seq).padStart(12, '0')}`
      const created: StoredEntry = {
        id,
        projectId: 'apollo',
        recordId,
        memberId: member.memberId,
        workDate: body.workDate,
        minutes: body.minutes,
        ...(body.description !== undefined && {
          description: body.description,
        }),
        revision: 1,
        createdAt: '2026-12-20T10:00:00Z',
        updatedAt: '2026-12-20T10:00:00Z',
      }
      entries = [created, ...entries]
      await route.fulfill({ status: 201, json: created })
      return
    }

    const entryId = url.pathname.split('/').at(-1) ?? ''
    expect(request.headers()['x-csrf-token']).toBe(member.csrfToken)
    const refusal = refusals.shift()
    if (refusal) {
      await route.fulfill({
        status: refusal.status,
        json: { code: refusal.code, message: '' },
      })
      return
    }
    const existing = entries.find((one) => one.id === entryId)
    if (!existing) {
      await route.fulfill({
        status: 404,
        json: { code: 'work_time_entry_not_found', message: '' },
      })
      return
    }
    if (request.method() === 'PUT') {
      const body = request.postDataJSON() as {
        revision: number
        workDate: string
        minutes: number
        description?: string
      }
      if (body.revision !== existing.revision) {
        await route.fulfill({
          status: 409,
          json: { code: 'stale_work_time_entry_revision', message: '' },
        })
        return
      }
      const updated: StoredEntry = {
        ...existing,
        workDate: body.workDate,
        minutes: body.minutes,
        revision: existing.revision + 1,
        updatedAt: '2026-12-20T12:00:00Z',
      }
      if (body.description !== undefined) updated.description = body.description
      else delete updated.description
      entries = entries.map((one) => (one.id === entryId ? updated : one))
      await route.fulfill({ json: updated })
      return
    }
    if (request.method() === 'DELETE') {
      const rev = Number(url.searchParams.get('revision'))
      if (rev !== existing.revision) {
        await route.fulfill({
          status: 409,
          json: { code: 'stale_work_time_entry_revision', message: '' },
        })
        return
      }
      entries = entries.filter((one) => one.id !== entryId)
      await route.fulfill({
        json: {
          ...existing,
          revision: existing.revision + 1,
          voidedAt: '2026-12-20T13:00:00Z',
        },
      })
    }
  })

  return {
    keys,
    refusals,
    bumpRevision: (id: string) => {
      entries = entries.map((one) =>
        one.id === id ? { ...one, revision: one.revision + 1 } : one,
      )
    },
  }
}

async function logEntryFlow(page: Page) {
  const { keys, refusals } = await serveWorkTime(page, {
    teamWorkTime: true,
    teamOtherMinutes: 120,
    summaryFailures: 1,
  })
  await page.goto(recordPath, { waitUntil: 'commit' })
  await tab(page, 'Work time').click(firstPage)

  const panel = page.getByRole('tabpanel', { name: 'Work time' })
  await expect(panel).toContainText('No work time logged yet')
  await expect(panel).toContainText('Couldn’t load the total')
  await expect(panel).not.toContainText('total 0h')
  await button(panel, 'Try again').click()
  await expect(panel).toContainText('My total 0h')
  await expect(panel).toContainText('Team total 2h')

  await button(panel, 'Log work time').click()
  const dialog = page.getByRole('dialog', { name: 'Log work time' })
  const hours = dialog.getByRole('textbox', { name: 'Hours' })
  const note = dialog.getByRole('textbox', { name: 'Description (optional)' })

  // Invalid hours rejected client-side before sending.
  await hours.fill('25')
  await button(dialog, 'Log').click()
  await expect(hours).toHaveAttribute('aria-invalid', 'true')
  await expect(hours).toBeFocused()
  await expect(dialog).toContainText(
    'Enter 24 hours or less and at least 1 minute, with up to two decimals, such as 1.5',
  )
  expect(keys).toHaveLength(0)

  // Daily limit refusal appears under the hours field and focuses it.
  refusals.push({ status: 409, code: 'work_time_daily_limit_exceeded' })
  await hours.fill('6.5')
  await note.fill('Implemented validation\nChecked layout')
  await button(dialog, 'Log').click()
  await expect(dialog).toContainText('Exceeds the daily work time limit.')
  await expect(hours).toHaveAttribute('aria-invalid', 'true')
  await expect(hours).toBeFocused()
  expect(keys).toHaveLength(1)

  // Reducing hours sends a new idempotency key and succeeds.
  await hours.fill('1.5')
  await button(dialog, 'Log').click()
  await expect(dialog).toHaveCount(0)
  expect(keys).toHaveLength(2)
  expect(keys[0]).toBeTruthy()
  expect(keys[1]).not.toBe(keys[0])

  await expect(panel).toContainText('My total 1h 30m')
  await expect(panel).toContainText('Team total 3h 30m')
  await expect(panel.getByRole('listitem')).toHaveCount(1)
  await expect(panel).toContainText('Implemented validation')
  await expect(button(panel, 'Log work time')).toBeFocused()
}

async function editStaleAndVoidFlow(page: Page) {
  const entryId = '01981f3e-0000-7d3a-9c41-000000000001'
  const { bumpRevision } = await serveWorkTime(page, {
    entries: [
      {
        id: entryId,
        projectId: 'apollo',
        recordId,
        memberId: member.memberId,
        workDate: '2026-12-20',
        minutes: 90,
        description: 'Initial work',
        revision: 1,
        createdAt: '2026-12-20T09:00:00Z',
        updatedAt: '2026-12-20T09:00:00Z',
      },
    ],
  })
  await page.goto(recordPath, { waitUntil: 'commit' })
  await tab(page, 'Work time').click(firstPage)

  const panel = page.getByRole('tabpanel', { name: 'Work time' })
  await expect(panel).toContainText('My total 1h 30m')
  await expect(panel).not.toContainText('Team total')
  await expect(panel).toContainText('Initial work')

  await button(panel, 'Actions for 2026-12-20, 1h 30m').click()
  await page.getByRole('menuitem', { name: 'Edit' }).click()
  const dialog = page.getByRole('dialog', { name: 'Edit work time' })
  const hours = dialog.getByRole('textbox', { name: 'Hours' })
  const note = dialog.getByRole('textbox', { name: 'Description (optional)' })
  await expect(hours).toHaveValue('1.5')

  await hours.fill('2')
  await note.fill('Revised work')
  bumpRevision(entryId)
  await button(dialog, 'Save').click()
  await expect(dialog.getByRole('alert')).toHaveText(
    'This entry was just changed. Review it and try again.',
  )

  // Retry after refresh succeeds with the updated revision.
  await button(dialog, 'Save').click()
  await expect(dialog).toHaveCount(0)
  await expect(panel).toContainText('My total 2h')
  await expect(panel).toContainText('Revised work')

  // The focus goes back to the row, also after a choice in the calendar.
  const actions = button(panel, 'Actions for 2026-12-20, 2h')
  await expect(actions).toBeFocused()
  await actions.click()
  await page.getByRole('menuitem', { name: 'Edit' }).click()
  await dialog.getByRole('button', { name: /^Date/ }).click()
  const calendar = page.getByRole('dialog', { name: 'Date', exact: true })
  await calendar.getByRole('button', { name: /December 18, 2026/ }).click()
  await expect(calendar).toHaveCount(0)
  await button(dialog, 'Save').click()
  await expect(dialog).toHaveCount(0)
  const moved = button(panel, 'Actions for 2026-12-18, 2h')
  await expect(moved).toBeFocused()

  // Voiding asks for confirmation first and removes the entry.
  await moved.click()
  await page.getByRole('menuitem', { name: 'Void' }).click()
  const confirm = page.getByRole('alertdialog', {
    name: 'Void this work time entry?',
  })
  await expect(confirm).toContainText(
    'Voided entries no longer count toward totals and cannot be restored.',
  )
  await button(confirm, 'Void').click()
  await expect(confirm).toHaveCount(0)
  await expect(panel).toContainText('My total 0h')
  await expect(panel).toContainText('No work time logged yet')
}

async function readOnlyAndDisabledFlow(page: Page) {
  await serveWorkTime(page, {
    role: 'viewer',
    teamWorkTime: true,
    summaryForbidden: true,
    entries: [
      {
        id: '01981f3e-0000-7d3a-9c41-000000000002',
        projectId: 'apollo',
        recordId,
        memberId: member.memberId,
        workDate: '2026-12-19',
        minutes: 60,
        description: 'Reviewed release plan',
        revision: 1,
        createdAt: '2026-12-19T09:00:00Z',
        updatedAt: '2026-12-19T09:00:00Z',
      },
      {
        id: '01981f3e-0000-7d3a-9c41-000000000003',
        projectId: 'apollo',
        recordId,
        memberId: member.memberId,
        nodeId: 'plan',
        workDate: '2026-12-18',
        minutes: 30,
        revision: 1,
        createdAt: '2026-12-18T09:00:00Z',
        updatedAt: '2026-12-18T09:00:00Z',
      },
    ],
  })
  await page.goto(recordPath, { waitUntil: 'commit' })
  await tab(page, 'Work time').click(firstPage)

  const panel = page.getByRole('tabpanel', { name: 'Work time' })
  await expect(panel).toContainText('My total 1h')
  await expect(panel).not.toContainText('Team total')
  await expect(panel).toContainText('Reviewed release plan')
  await expect(panel).toContainText('Logged on a node')
  await expect(button(panel, 'Log work time')).toHaveCount(0)
  await expect(button(panel, /^Actions for/)).toHaveCount(0)

  // Types with workTimeTracking disabled hide the tab completely.
  await serveWorkTime(page, { role: 'viewer', workTimeTracking: 'disabled' })
  await page.reload({ waitUntil: 'commit' })
  await expect(tab(page, 'Comments')).toBeVisible(firstPage)
  await expect(tab(page, 'Work time')).toHaveCount(0)
}

export const timeFlows = [
  [
    'a member logs work time after validation and daily limit refusals',
    'editor',
    logEntryFlow,
  ],
  [
    'a member retries a stale work time edit and voids the entry',
    'editor',
    editStaleAndVoidFlow,
  ],
  [
    'a viewer sees own work time without actions and disabled types hide the tab',
    'viewer',
    readOnlyAndDisabledFlow,
  ],
] as const
