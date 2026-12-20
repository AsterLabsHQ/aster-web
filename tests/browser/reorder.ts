import { expect, type Page } from '@playwright/test'
import { openForm } from './form-parts'

export async function reorder(page: Page, book: string) {
  const scope = await openForm(page, book, 'reorderlist--default')
  const title = scope.getByRole('button', { name: 'Move Title' })
  const list = scope.locator('[data-aster-scroll]')
  await expect(title).toBeVisible()
  const start = await title.boundingBox()
  const bounds = await list.boundingBox()
  if (!start || !bounds) throw Error('Missing reorder list')
  const x = start.x + start.width / 2
  await page.mouse.move(x, start.y + start.height / 2)
  await page.mouse.down()
  await page.mouse.move(x, bounds.y + bounds.height + start.height)
  await expect
    .poll(() =>
      list.evaluate(
        (el) =>
          el.scrollTop > 0 && el.scrollTop + el.clientHeight >= el.scrollHeight,
      ),
    )
    .toBe(true)
  await page.mouse.up()
  await expect(scope.getByRole('button').last()).toHaveAccessibleName(
    'Move Title',
  )
  await expect(scope.getByRole('status')).toHaveText('Title, position 6 of 6')
  await expect(title).toBeFocused()
  await expect(title).toBeInViewport({ ratio: 1 })
  await title.click()
  await expect(page.getByRole('menuitem', { name: 'Move down' })).toBeDisabled()
  await page.getByRole('menuitem', { name: 'Move up' }).click()
  await expect(scope.getByRole('button').nth(4)).toHaveAccessibleName(
    'Move Title',
  )
  await expect(title).toBeFocused()
}
