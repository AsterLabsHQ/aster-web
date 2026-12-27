import { expect, type Locator, type Page } from '@playwright/test'
import { recordId, recordPath, serveRecord } from './records'
import { member, noContent } from './session'

const firstPage = { timeout: 20_000 }
const button = (scope: Page | Locator, name: string) =>
  scope.getByRole('button', { name, exact: true })
const list = (page: Page, name: string) =>
  page.getByRole('main').getByRole('list', { name, exact: true })

type Report = {
  kind: string
  url: string
  title: string
  state?: string
  recordIds?: string[]
}
const at = '2026-12-20T09:00:00Z'
const pull = {
  kind: 'pull_request',
  url: 'https://code.test/team/app/pull/12',
  title: 'Cut the trailer',
  state: 'merged',
}
const branch = {
  kind: 'branch',
  url: 'https://code.test/team/app/tree/trailer',
  title: 'trailer',
}

async function serveDevelopment(page: Page, initial: Report[]) {
  await serveRecord(page)
  let count = 0
  const linkOf = ({ kind, url, title, state }: Report) => {
    count += 1
    return {
      kind,
      url,
      title,
      ...(state !== undefined && { state }),
      id: '01981f3e-7b52-7d3a-9c41-3f2b6a1d5e4' + String(count),
      recordId,
      createdAt: at,
      updatedAt: at,
    }
  }
  const state = {
    links: initial.map(linkOf),
    sent: [] as Report[],
    // Answers the next report with this rejection.
    reject: undefined as string | undefined,
    // Refuses the next removal.
    refuse: false,
  }
  const project = '/open/v1/projects/apollo'
  const links = `${project}/records/${recordId}/development-links`
  await page.route(links, (route) =>
    route.fulfill({ json: { items: state.links } }),
  )
  await page.route(project + '/development-links:report', async (route) => {
    const report = route.request().postDataJSON() as Report
    state.sent.push(report)
    const { reject } = state
    state.reject = undefined
    if (reject === undefined) state.links = [linkOf(report), ...state.links]
    await route.fulfill({
      json: {
        items: reject === undefined ? state.links.slice(0, 1) : [],
        rejections: reject === undefined ? [] : [{ recordId, code: reject }],
      },
    })
  })
  await page.route(links + '/*', async (route) => {
    expect(route.request().method()).toBe('DELETE')
    expect(route.request().headers()['x-csrf-token']).toBe(member.csrfToken)
    if (state.refuse) {
      state.refuse = false
      await route.fulfill({
        status: 403,
        json: { code: 'forbidden', message: '' },
      })
      return
    }
    const id = route.request().url().split('/').at(-1)
    state.links = state.links.filter((link) => link.id !== id)
    await noContent(route)
  })
  await page.goto(recordPath, { waitUntil: 'commit' })
  await page.getByRole('tab', { name: 'Development' }).click(firstPage)
  return state
}

async function changes(page: Page) {
  const state = await serveDevelopment(page, [])
  const main = page.getByRole('main')
  await expect(main).toContainText('No development work yet')
  const add = button(main, 'Add development link')
  await add.click()
  const dialog = page.getByRole('dialog', { name: 'Add development link' })
  const address = dialog.getByRole('textbox', { name: 'Address' })
  const title = dialog.getByRole('textbox', { name: 'Title' })
  await address.fill('code.test/team/app')
  await button(dialog, 'Add').click()
  await expect(address).toBeFocused()
  await expect(dialog).toContainText('Enter an address that starts with')

  // The address tells what it leads to, and the person can say it better.
  await address.fill(branch.url)
  await expect(title).toHaveValue('trailer')
  await expect(dialog.getByRole('combobox', { name: 'Type' })).toHaveText(
    'Branch',
  )
  await expect(dialog.getByRole('combobox', { name: 'State' })).toHaveCount(0)
  await address.fill(pull.url)
  await expect(title).toHaveValue('app #12')
  await title.fill(pull.title)
  await dialog.getByRole('combobox', { name: 'State' }).click()
  await page.getByRole('option', { name: 'Merged' }).click()
  state.reject = 'development_link_limit'
  await button(dialog, 'Add').click()
  await expect(dialog.getByRole('alert')).toContainText('at most 100')
  await button(dialog, 'Add').click()
  await expect(dialog).toHaveCount(0)
  await expect(add).toBeFocused()
  expect(state.sent).toEqual([
    { ...pull, recordIds: [recordId] },
    { ...pull, recordIds: [recordId] },
  ])

  const pulls = list(page, 'Pull requests')
  await expect(pulls).toContainText('Merged')
  const link = pulls.getByRole('link', { name: pull.title })
  await expect(link).toHaveAttribute('href', pull.url)
  await expect(link).toHaveAttribute('target', '_blank')

  // A refusal stands in the row, the next try works, and somebody can undo it.
  const unlink = button(pulls, 'Unlink Cut the trailer')
  state.refuse = true
  await unlink.click()
  await expect(pulls.getByRole('alert')).toContainText('change links')
  await unlink.click()
  // The group stays, and with it the place for the focus.
  await expect(pulls).toHaveCount(0)
  await expect(
    main.getByRole('region', { name: 'Pull requests' }),
  ).toBeFocused()
  const notice = page.getByRole('dialog', { name: 'Cut the trailer unlinked' })
  await button(notice, 'Undo').click()
  await expect(pulls.getByRole('link')).toHaveText(pull.title)
  expect(state.sent).toHaveLength(3)
}

async function reads(page: Page) {
  await serveDevelopment(page, [pull, branch])
  await expect(list(page, 'Pull requests')).toContainText('Merged')
  await expect(
    list(page, 'Branches').getByRole('link', { name: 'trailer' }),
  ).toHaveAttribute('href', branch.url)
  await expect(list(page, 'Commits')).toHaveCount(0)
  const main = page.getByRole('main')
  await expect(button(main, 'Add development link')).toHaveCount(0)
  await expect(main.getByRole('button', { name: /^Unlink/ })).toHaveCount(0)
}

export const developmentFlows = [
  ['an item gets a pull request and loses it again', 'editor', changes],
  ['a viewer reads the development work of an item', 'viewer', reads],
] as const
