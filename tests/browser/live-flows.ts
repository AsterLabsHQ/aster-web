import { expect, type Page } from '@playwright/test'
import type { components } from '../../packages/transport/src/contract'
import { serveList } from './record-list'
import { record, recordId, recordPath, serveRecord } from './records'
import { member } from './session'

type Api = components['schemas']
type News = Pick<Api['RecordChangePage'], 'items'> & {
  readonly unavailableIds?: string[]
}
const firstPage = { timeout: 20_000 }
// The next question comes after five seconds.
const soon = { timeout: 15_000 }

// The server tells each piece of news once.
async function serveChanges(page: Page) {
  const questions: Api['RecordChangeInput'][] = []
  const news: (News | 'expired')[] = []
  await page.route('/open/v1/projects/apollo/records:changes', (route) => {
    const request = route.request()
    expect(request.headers()['x-csrf-token']).toBe(member.csrfToken)
    const question = request.postDataJSON() as Api['RecordChangeInput']
    questions.push(question)
    const next = question.cursor === undefined ? undefined : news.shift()
    if (next === 'expired')
      return route.fulfill({
        status: 410,
        json: { code: 'record_change_cursor_expired', message: '' },
      })
    return route.fulfill({
      json: {
        cursor: 'after-' + String(questions.length),
        hasMore: false,
        configRevision: 1,
        items: [],
        unavailableIds: [],
        ...next,
      },
    })
  })
  return { questions, tell: (one: News | 'expired') => news.push(one) }
}

const grid = (page: Page) => page.getByRole('grid', { name: 'Work items' })
const row = (page: Page, name: string) =>
  grid(page).getByRole('row').filter({ hasText: name })

async function list(page: Page) {
  const { state } = await serveList(page)
  const { questions, tell } = await serveChanges(page)
  await page.goto('/s/design/p/apollo/m/story', { waitUntil: 'commit' })
  await expect(grid(page)).toHaveAttribute('aria-rowcount', '241', firstPage)
  await grid(page).hover()
  await page.mouse.wheel(0, 2000)
  const seen = row(page, 'Story number 60')
  await expect(seen).toBeVisible()
  const before = await seen.boundingBox()
  const other = state.rows.find(({ title }) => title === 'Story number 61')
  if (!other) throw new Error('No row')
  other.title = 'Renamed by somebody else'
  other.revision = 'c'.repeat(64)
  const reads = state.questions.length
  tell({ items: [{ id: other.id, revision: other.revision }] })
  await expect(row(page, 'Renamed by somebody else')).toBeVisible(soon)
  // The list did not move under the eyes of the person.
  expect(await seen.boundingBox()).toEqual(before)
  expect(questions.at(-1)?.recordIds).toContain(other.id)
  // A change that the list has already is no reason to read it again.
  const after = state.questions.length
  expect(after).toBeGreaterThan(reads)
  const asked = questions.length
  tell({ items: [{ id: other.id, revision: other.revision }] })
  await expect.poll(() => questions.length, soon).toBeGreaterThan(asked + 1)
  expect(state.questions).toHaveLength(after)
  // The server forgot the place, so everything can be old.
  tell('expired')
  await expect.poll(() => state.questions.length, soon).toBeGreaterThan(after)
  expect(
    questions.some(({ cursor }, at) => at > 0 && cursor === undefined),
  ).toBe(true)
}

async function item(page: Page) {
  const { state, changeBehind } = await serveRecord(page)
  const { tell } = await serveChanges(page)
  await page.goto(recordPath, { waitUntil: 'commit' })
  const main = page.getByRole('main')
  const title = main.getByRole('heading', { level: 2 })
  await expect(title).toHaveText(record.title, firstPage)
  const draft = main.getByRole('textbox', { name: 'Comment' })
  await draft.fill('I will look at it')
  function changed(more: object) {
    changeBehind(more)
    tell({ items: [{ id: recordId, revision: state.record.revision }] })
  }
  changed({ title: 'Export everything' })
  await expect(title).toHaveText('Export everything', soon)
  await expect(draft).toBeFocused()
  await expect(draft).toHaveText('I will look at it')

  // An open editor keeps the state that the person began with.
  await main.getByRole('button', { name: /^Edit Effort/ }).click()
  const effort = main.getByRole('textbox', { name: 'Effort' })
  await effort.fill('12.5')
  changed({ values: { ...state.record.values, effort: 120 } })
  // The question after the news shows that the page has heard it.
  await page.waitForRequest(/records:changes/, soon)
  await page.waitForRequest(/records:changes/, soon)
  await expect(effort).toHaveValue('12.5')
  await effort.press('Enter')
  await expect(page.locator('[data-toast]').first()).toContainText(
    'Somebody else changed this item',
  )
  await expect(
    main.getByRole('button', { name: /^Edit Effort/ }),
  ).toContainText('120')
  expect(state.record.values).toMatchObject({ effort: 120 })
}

export const liveFlows = [
  [
    'a list follows the changes of others and stays in its place',
    'editor',
    list,
  ],
  ['an open item follows others, but not under an open editor', 'editor', item],
] as const
