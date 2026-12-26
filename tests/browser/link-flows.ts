import { expect, type Locator, type Page } from '@playwright/test'
import { recordId, recordPath, serveRecord } from './records'
import { member, noContent } from './session'

const firstPage = { timeout: 20_000 }
const button = (scope: Page | Locator, name: string) =>
  scope.getByRole('button', { name, exact: true })
const list = (page: Page, name: string) =>
  page.getByRole('main').getByRole('list', { name, exact: true })
const idOf = (count: number) =>
  '01981f3e-7b52-7d3a-9c41-3f2b6a1d5e0' + String(count)

type Link = { relationId: string; sourceId: string; targetId: string }
const items = [
  { id: idOf(1), typeId: 'task', title: 'Cut the trailer' },
  { id: idOf(2), typeId: 'story', title: 'Plan the trailer' },
  { id: idOf(3), typeId: 'story', title: 'Show the trailer' },
  { id: recordId, typeId: 'story', title: 'Export the trailer' },
]

async function serveLinks(page: Page, initial: Link[]) {
  await serveRecord(page)
  let links = initial
  const refusals = new Map<string, { status: number; code: string }>()
  const sent: unknown[] = []
  const record = '/open/v1/projects/apollo/records/' + recordId
  await page.route(
    (url) => url.pathname === record + '/links',
    async (route) => {
      const all = links.map((link) => {
        const out = link.sourceId === recordId
        const other = out ? link.targetId : link.sourceId
        return {
          ...link,
          direction: out ? 'outbound' : 'inbound',
          record: {
            ...items.find(({ id }) => id === other),
            status: 'open',
            revision: '1'.repeat(64),
          },
        }
      })
      // One link on the first page, the others on the second one.
      const older = new URL(route.request().url()).searchParams.has('cursor')
      await route.fulfill({
        json: {
          configRevision: 1,
          items: older ? all.slice(1) : all.slice(0, 1),
          ...(!older && all.length > 1 && { nextCursor: 'older' }),
        },
      })
    },
  )
  function refused(id: string) {
    const refusal = refusals.get(id)
    refusals.delete(id)
    return refusal
  }
  await page.route('/open/v1/projects/apollo/links', async (route) => {
    const link = route.request().postDataJSON() as Link
    sent.push(link)
    const refusal = refused(link.targetId)
    if (!refusal) links = [...links, link]
    await route.fulfill(
      refusal
        ? { status: refusal.status, json: { code: refusal.code, message: '' } }
        : { status: 201, json: link },
    )
  })
  await page.route('/open/v1/projects/apollo/links/*/*/*', async (route) => {
    expect(route.request().method()).toBe('DELETE')
    expect(route.request().headers()['x-csrf-token']).toBe(member.csrfToken)
    const [targetId = '', sourceId, relationId] = new URL(
      route.request().url(),
    ).pathname
      .split('/')
      .reverse()
    const refusal = refused(targetId)
    if (!refusal)
      links = links.filter(
        (link) =>
          link.targetId !== targetId ||
          link.sourceId !== sourceId ||
          link.relationId !== relationId,
      )
    if (refusal)
      await route.fulfill({
        status: refusal.status,
        json: { code: refusal.code, message: '' },
      })
    else await noContent(route)
  })
  await page.route('/open/v1/search', async (route) => {
    const { query, typeIds, projectIds } = route.request().postDataJSON() as {
      query: string
      typeIds: string[]
      projectIds: string[]
    }
    expect(projectIds).toEqual(['apollo'])
    await route.fulfill({
      json: {
        groups: [
          {
            category: 'work_items',
            items: items
              .filter(
                ({ typeId, title }) =>
                  typeIds.includes(typeId) &&
                  title.toLowerCase().includes(query),
              )
              .map(({ id, title }) => ({
                id,
                title,
                kind: 'work_item',
                projectId: 'apollo',
                spaceId: 'design',
                matchedScopes: ['title'],
                snippet: { text: title, highlights: [] },
              })),
          },
        ],
      },
    })
  })
  return { refusals, sent }
}
async function openLinks(page: Page) {
  await page.goto(recordPath, { waitUntil: 'commit' })
  await page.getByRole('tab', { name: 'Links' }).click(firstPage)
}
async function choose(
  page: Page,
  dialog: Locator,
  field: string,
  names: string[],
) {
  await dialog.getByRole('combobox', { name: field }).click()
  await page
    .getByRole('combobox', { name: 'Search by title or code' })
    .fill('trailer')
  for (const name of names)
    await page.getByRole('option', { name, exact: true }).click()
}

async function addsAndRemoves(page: Page) {
  const { refusals, sent } = await serveLinks(page, [])
  await openLinks(page)
  await expect(page.getByRole('main')).toContainText('No links yet')

  const add = button(page, 'Add links')
  await add.click()
  const dialog = page.getByRole('dialog', { name: 'Add links' })
  await button(dialog, 'Add').click()
  await expect(dialog).toContainText('Choose at least one item')

  // Another relation leads to items of another type.
  await dialog.getByRole('combobox', { name: 'Relation' }).click()
  await page.getByRole('option', { name: 'Blocks', exact: true }).click()
  refusals.set(idOf(3), { status: 409, code: 'relation_limit' })
  await choose(page, dialog, 'Story', ['Plan the trailer', 'Show the trailer'])
  // Nothing is linked with itself.
  await expect(
    page.getByRole('option', { name: 'Export the trailer' }),
  ).toHaveCount(0)
  await page.keyboard.press('Escape')
  await button(dialog, 'Add').click()

  // The first one is in, the form keeps the other one with the reason.
  await expect(dialog.getByRole('alert')).toHaveText(
    'Couldn’t link Show the trailer: The limit of links is reached.',
  )
  await expect(dialog).not.toContainText('Plan the trailer')
  // What was refused can be taken out without a search.
  const choice = dialog.getByRole('combobox', { name: 'Story' })
  await choice.click()
  const refusedOne = page.getByRole('option', { name: 'Show the trailer' })
  await refusedOne.click()
  await expect(choice).toHaveText('Choose items')
  await refusedOne.click()
  await page.keyboard.press('Escape')
  await button(dialog, 'Add').click()
  await expect(dialog).toHaveCount(0)
  await expect(add).toBeFocused()
  expect(sent).toEqual([
    { relationId: 'blocks', sourceId: recordId, targetId: idOf(2) },
    { relationId: 'blocks', sourceId: recordId, targetId: idOf(3) },
    { relationId: 'blocks', sourceId: recordId, targetId: idOf(3) },
  ])

  const blocks = list(page, 'Blocks')
  await expect(blocks.getByRole('listitem')).toHaveCount(1)
  await button(page, 'Load more').press('Enter')
  await expect(blocks.getByRole('listitem')).toHaveCount(2)
  await expect(page.getByText('That’s everything')).toBeFocused()

  // A refusal stands in the row, the next try works, and somebody can undo it.
  const unlink = button(blocks, 'Unlink Plan the trailer')
  refusals.set(idOf(2), {
    status: 403,
    code: 'record_link_capacity_forbidden',
  })
  await unlink.click()
  await expect(blocks.getByRole('alert')).toHaveText(
    'Only project administrators can change links of this kind.',
  )
  await unlink.click()
  await expect(blocks.getByRole('listitem')).toHaveCount(1)
  await expect(button(blocks, 'Unlink Show the trailer')).toBeFocused()
  await button(page, 'Undo').click()
  // The link comes back at the end of the list.
  await button(page, 'Load more').click()
  await expect(blocks).toContainText('Plan the trailer')

  // A list without items stays, and with it the place for the focus.
  await button(blocks, 'Unlink Plan the trailer').click()
  await expect(blocks.getByRole('listitem')).toHaveCount(1)
  await button(blocks, 'Unlink Show the trailer').press('Enter')
  await expect(page.getByRole('region', { name: 'Blocks' })).toBeFocused()
  // The newest message stands first.
  await button(page, 'Undo').first().click()
  await blocks.getByRole('link', { name: 'Show the trailer' }).click()
  await expect(page).toHaveURL('/s/design/p/apollo/r/' + idOf(3))
}

async function readsOnly(page: Page) {
  await serveLinks(page, [
    { relationId: 'parts', sourceId: recordId, targetId: idOf(1) },
    { relationId: 'blocks', sourceId: idOf(2), targetId: recordId },
  ])
  await openLinks(page)
  await expect(list(page, 'Tasks')).toContainText('Cut the trailer')
  await button(page, 'Load more').click()
  await expect(list(page, 'Blocked by')).toContainText('Plan the trailer')
  await expect(page.getByRole('button', { name: /^Unlink/ })).toHaveCount(0)
  await expect(button(page, 'Add links')).toHaveCount(0)
}

export const linkFlows = [
  ['an item gets links and loses them again', 'editor', addsAndRemoves],
  ['a viewer reads the links of an item', 'viewer', readsOnly],
] as const
