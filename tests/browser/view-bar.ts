import { expect, type Page } from '@playwright/test'

export async function checkViewBar(
  page: Page,
  open: (story: string, width: number) => Promise<void>,
) {
  await open('viewbar--many', 640)
  const tabs = page.getByRole('tablist')
  const first = tabs.getByRole('tab', { name: 'All' })
  const current = tabs.getByRole('tab', { name: 'This sprint' })
  const release = tabs.getByRole('tab', { name: /^Release planning/ })
  const more = page.getByRole('button', { name: 'More', exact: true })
  const add = page.getByRole('button', { name: 'New view', exact: true })
  await expect(release).toBeVisible()
  const buttons = await Promise.all(
    [first, current, more, add].map((button) => button.elementHandle()),
  )
  async function row() {
    const rects = await page.evaluate(
      (nodes) =>
        nodes.map((node) => {
          const { x, y, width, height } = node.getBoundingClientRect()
          return { x, y, width, height, connected: node.isConnected }
        }),
      buttons,
    )
    let right = 0
    for (const rect of rects) {
      expect(rect.connected).toBe(true)
      expect(rect.width).toBeGreaterThanOrEqual(24)
      expect(rect.height).toBeGreaterThanOrEqual(24)
      expect(rect.x).toBeGreaterThanOrEqual(right)
      expect(rect.y).toBe(rects[0]?.y)
      right = rect.x + rect.width
    }
    await expect(add).toBeInViewport({ ratio: 1 })
    return right
  }
  const wide = await row()
  await current.press('ArrowRight')
  await expect(release).toBeFocused()
  await page.setViewportSize({ width: 340, height: 520 })
  await expect(release).toBeHidden()
  await expect(current).toBeFocused()
  expect(await row()).toBeLessThan(wide)
  await page.keyboard.press('Tab')
  await expect(more).toBeFocused()
  await more.press('Enter')
  const dialog = page.getByRole('dialog', { name: 'More', exact: true })
  const search = dialog.getByRole('combobox')
  await expect(search).toBeFocused()
  await expect(search).toBeInViewport({ ratio: 1 })
  await expect(
    dialog.getByRole('option', { name: /^Release planning/ }),
  ).toBeVisible()
  await search.fill('waiting')
  await expect(dialog.getByRole('option')).toHaveCount(1)
  await search.press('Enter')
  await expect(dialog).toBeHidden()
  const review = /^Waiting for my review/
  const selected = tabs.getByRole('tab', { name: review, selected: true })
  await expect(selected).toBeFocused()
  await expect(selected).toBeInViewport({ ratio: 1 })
  const panel = page.getByRole('tabpanel', { name: review })
  await expect(panel.getByRole('status')).toHaveText('Waiting for my review')
  const urgent = panel.getByRole('button', { name: 'Urgent' })
  await urgent.press('Space')
  await expect(urgent).toBeFocused()
  await expect(urgent).toBeInViewport({ ratio: 1 })
  await expect(panel.getByRole('status')).toHaveText(
    'Waiting for my review Urgent',
  )
  await add.click()
  await expect(
    tabs.getByRole('tab', { selected: true, name: /^New view/ }),
  ).toBeFocused()
  await expect(page.getByRole('status')).toHaveText('New view')

  await open('viewbar--long-names', 380)
  const long = tabs.getByRole('tab', { name: /^跨端协作平台/, selected: true })
  await expect(long).toBeInViewport({ ratio: 1 })
  await expect(
    page.getByRole('button', { name: '更多', exact: true }),
  ).toBeInViewport({ ratio: 1 })
  await long.press('Home')
  await expect(tabs.getByRole('tab', { name: '全部' })).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('status')).toHaveText('全部')
}
