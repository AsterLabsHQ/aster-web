import { expect, type Page, type Route } from '@playwright/test'
import { serveProgress } from './bulk'
import { button, pick, row, selectionBar, story, table } from './list-page'
import { serveList } from './record-list'
import { member } from './session'
import { chooseFinish, finishForm } from './quick-workflow'

const project = '/s/design/p/apollo'
const path = '/open/v1/projects/apollo/records/batch-'
const done = 'Mark done'
const mine = 'Assign to me'
const notice = (page: Page) =>
  page.getByRole('region', { name: 'Notifications' })

async function open(page: Page, type: string, title: string) {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto(project + '/m/' + type, { waitUntil: 'commit' })
  await expect(row(page, title)).toBeVisible({ timeout: 20_000 })
}

// Let the real list fixture answer after the test has checked the pending command.
async function holdPreview(page: Page, operation: 'transition' | 'update') {
  const requests: Route[] = []
  const attempts: (string | undefined)[] = []
  await page.route(path + operation + ':preview', (route) => {
    requests.push(route)
  })
  await page.route(path + operation + ':apply', (route) => {
    attempts.push(route.request().headers()['idempotency-key'])
    return route.fallback()
  })
  return {
    attempts,
    requests,
    async pending(label: string) {
      await expect.poll(() => requests.length).toBe(1)
      const bar = selectionBar(page)
      await expect(bar.getByRole('status', { name: label + '…' })).toBeVisible()
      await expect(button(bar, 'Clear selection')).toBeDisabled()
      await expect(page.getByRole('dialog')).toHaveCount(0)
      expect(attempts).toEqual([])
      const [request] = requests
      if (!request) throw Error('MISSING_PREVIEW')
      return request
    },
  }
}

async function assigns(page: Page) {
  const { state } = await serveList(page)
  const [shared, unchanged] = state.rows.filter((one) => one.typeId === 'task')
  if (!shared || !unchanged) throw Error('LIST_SHORT')
  shared.assigneeIds = [member.memberId, 'liam']
  unchanged.assigneeIds = [member.memberId]
  const original = structuredClone(unchanged)
  const expected = {
    id: shared.id,
    revision: shared.revision,
    assigneeIds: [member.memberId],
  }
  const hold = await holdPreview(page, 'update')
  await open(page, 'task', shared.title)
  await pick(page, shared.title).click()
  await pick(page, unchanged.title).click()
  const bar = selectionBar(page)
  await button(bar, mine).dblclick()
  const pending = await hold.pending(mine)
  await pending.fallback()
  await expect(notice(page)).toContainText('1 item changed')
  await expect(bar).toBeHidden()
  await expect(table(page)).toBeFocused()
  expect(shared.assigneeIds).toEqual([member.memberId])
  expect(unchanged).toEqual(original)
  expect(state.previews).toEqual([[expected]])
  expect(state.batches).toEqual(state.previews)
  expect(hold.attempts).toHaveLength(1)

  // A selection that already has exactly this owner needs no write.
  await pick(page, unchanged.title).click()
  await button(bar, mine).click()
  await expect(notice(page)).toContainText('0 items changed')
  await expect(table(page)).toBeFocused()
  expect(hold.requests).toHaveLength(1)
  expect(hold.attempts).toHaveLength(1)
  expect(unchanged).toEqual(original)
}

async function leaves(page: Page) {
  const { state } = await serveList(page)
  const hold = await holdPreview(page, 'transition')
  await open(page, 'story', story(1))
  await pick(page, story(1)).click()
  await button(selectionBar(page), done).click()
  const pending = await hold.pending(done)
  await page
    .getByRole('navigation', { name: 'Space navigation' })
    .getByRole('link', { name: 'Apollo' })
    .click()
  await expect(page).toHaveURL(project)
  const link = page.getByRole('main').getByRole('link', { name: 'Story' })
  await expect(link).toBeVisible()
  await pending.fallback()
  await link.click()
  await expect(row(page, story(1))).toContainText('In progress')
  await expect(selectionBar(page)).toBeHidden()
  expect(hold.attempts).toEqual([])
  expect(state.batches).toEqual([])
}

async function failedPreview(page: Page) {
  await serveList(page)
  const hold = await holdPreview(page, 'transition')
  await open(page, 'story', story(1))
  await pick(page, story(1)).click()
  await button(selectionBar(page), done).click()
  const pending = await hold.pending(done)
  await pending.abort('failed')
  const dialog = page.getByRole('dialog', { name: done })
  await expect(dialog).toContainText('Couldn’t reach the server')
  await expect(button(dialog, 'Apply changes')).toBeDisabled()
  await button(dialog, 'Cancel').click()
  await expect(pick(page, story(1))).toBeChecked()
  expect(hold.requests).toHaveLength(1)
  expect(hold.attempts).toEqual([])
}

async function conflict(page: Page) {
  const { state } = await serveList(page)
  const task = state.rows.find((one) => one.typeId === 'task')
  if (!task) throw Error('LIST_SHORT')
  task.assigneeIds = []
  const before = {
    id: task.id,
    revision: task.revision,
    assigneeIds: [member.memberId],
  }
  const attempts: (string | undefined)[] = []
  await page.route(path + 'update:apply', (route) => {
    attempts.push(route.request().headers()['idempotency-key'])
    if (attempts.length === 1) {
      task.revision = 'f'.repeat(64)
      task.title = 'Revised by another member'
      task.assigneeIds = ['liam']
    }
    return route.fallback()
  })
  await open(page, 'task', task.title)
  await pick(page, task.title).click()
  await button(selectionBar(page), mine).click()
  const dialog = page.getByRole('dialog', { name: mine })
  await expect(dialog).toContainText('These items changed')
  await expect(dialog.getByRole('link', { name: task.title })).toBeVisible()
  await expect(dialog).toContainText('Liam Chen')
  const apply = button(dialog, 'Apply changes')
  await expect(apply).toBeDisabled()
  expect(state.previews).toEqual([[before]])
  expect(state.batches).toEqual([])
  expect(attempts).toHaveLength(1)
  await button(dialog, 'Refresh selection').click()
  await expect(apply).toBeEnabled()
  const next = { ...before, revision: task.revision }
  expect(state.previews).toEqual([[before], [next]])
  expect(state.batches).toEqual([])
  expect(attempts).toHaveLength(1)
  await apply.click()
  await expect(dialog).toHaveCount(0)
  expect(state.batches).toEqual([[next]])
  expect(attempts).toHaveLength(2)
  expect(new Set(attempts).size).toBe(2)
  expect(task.assigneeIds).toEqual([member.memberId])
}

async function warns(page: Page) {
  const { state } = await serveList(page)
  const [first] = state.rows
  if (!first) throw Error('LIST_SHORT')
  await open(page, 'story', first.title)
  await pick(page, first.title).click()
  // Only the server preview discloses the additional effect.
  state.beforeSave = () => {
    state.archiving.add(first.id)
  }
  await button(selectionBar(page), done).click()
  const dialog = page.getByRole('dialog', { name: done })
  await expect(dialog).toContainText('This step also archives the item.')
  expect(state.previews).toHaveLength(1)
  expect(state.batches).toEqual([])
  await button(dialog, 'Apply changes').click()
  await expect(row(page, first.title)).toHaveCount(0)
  expect(state.batches).toEqual(state.previews)
  expect(state.previews).toHaveLength(1)
  expect(state.archived.has(first.id)).toBe(true)
}

async function many(page: Page) {
  const { state, progress, first } = await serveProgress(page)
  state.rows = state.rows.slice(0, 51)
  for (const one of state.rows) one.status = 'doing'
  await open(page, 'story', first.title)
  await table(page).getByRole('checkbox', { name: 'Select all rows' }).click()
  await button(selectionBar(page), done).click()
  const dialog = page.getByRole('dialog', { name: done })
  await expect(dialog).toContainText('51 actions to submit')
  await expect(button(dialog, 'Start bulk change')).toBeEnabled()
  await button(dialog, 'Cancel').click()
  await expect(pick(page, first.title)).toBeChecked()
  expect(state.previews).toEqual([])
  expect(state.batches).toEqual([])
  expect(progress.created).toEqual([])
}

export const quickFlows = [
  [
    'assign to me handles a double click and skips unchanged owners',
    'editor',
    assigns,
  ],
  [
    'leaving before the quick preview returns cancels the change',
    'editor',
    leaves,
  ],
  [
    'a failed quick preview keeps the selection without retrying',
    'editor',
    failedPreview,
  ],
  [
    'a quick write conflict shows current owners and needs a new decision',
    'editor',
    conflict,
  ],
  [
    'mark done asks for its required form before any preview',
    'editor',
    finishForm,
  ],
  ['mark done asks which finished status applies', 'editor', chooseFinish],
  ['mark done reuses a preview that also archives the item', 'editor', warns],
  ['mark done waits for confirmation above the direct limit', 'admin', many],
] as const
