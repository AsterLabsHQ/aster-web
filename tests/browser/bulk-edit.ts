import { expect, type Page } from '@playwright/test'
import { serveList } from './record-list'

export async function editFields(page: Page) {
  const { state } = await serveList(page)
  const one = state.rows[0]
  const two = state.rows[6]
  if (!one || !two) throw Error('LIST_SHORT')
  const effort = one.values.effort
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/s/design/p/apollo/m/story', { waitUntil: 'commit' })
  const grid = page.getByRole('grid', { name: 'Work items' })
  const check = (name: string) =>
    grid
      .getByRole('row')
      .filter({ has: page.getByRole('rowheader', { name, exact: true }) })
      .getByRole('checkbox')
  await check(one.title).click({ timeout: 20000 })
  await check(two.title).click()
  const bar = page.getByRole('toolbar', { name: 'Bulk actions' })
  await bar.getByRole('button', { name: 'Edit fields' }).click()
  const dialog = page.getByRole('dialog', { name: 'Edit fields' })
  const button = (name: string) =>
    dialog.getByRole('button', { name, exact: true })
  async function add(name: string) {
    await dialog.getByRole('combobox', { name: 'Add a field' }).click()
    await page.getByRole('option', { name, exact: true }).click()
  }
  await add('Goal')
  await button('Review changes').click()
  const goal = dialog.getByRole('textbox', { name: /Goal/ })
  await expect(goal).toBeFocused()
  expect(state.previews).toEqual([])
  await goal.fill('Check the design')
  await add('Area')
  const clear = dialog
    .getByRole('group', { name: 'Area' })
    .getByRole('checkbox', { name: 'Clear field' })
  await clear.check()
  const updates = () =>
    [one, two].map(({ id, revision }) => ({
      id,
      revision,
      values: { goal: 'Check the design', area: null },
    }))
  await button('Review changes').click()
  await expect(dialog).toContainText('2 items will change')
  await expect(dialog.getByRole('link', { name: one.title })).toBeVisible()
  expect(state.previews).toEqual([updates()])
  expect(state.batches).toEqual([])
  state.beforeSave = () => {
    one.title = 'Latest story'
    one.revision = 'b'.repeat(64)
  }
  await button('Apply changes').click()
  await expect(dialog).toContainText('These items changed')
  await expect(button('Apply changes')).toBeDisabled()
  expect(state.batches).toEqual([])
  await button('Back').click()
  await expect(goal).toHaveValue('Check the design')
  await expect(clear).toBeChecked()
  await button('Review changes').click()
  await expect(dialog.getByRole('link', { name: 'Latest story' })).toBeVisible()
  await expect(button('Apply changes')).toBeEnabled()
  const next = updates()
  expect(state.previews.at(-1)).toEqual(next)
  await button('Apply changes').click()
  await expect(dialog).toHaveCount(0)
  await expect(check(one.title)).not.toBeChecked()
  expect(state.batches).toEqual([next])
  expect(one.values).toMatchObject({ goal: 'Check the design', effort })
  expect(two.values).not.toHaveProperty('area')
}
