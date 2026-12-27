import { expect, type Locator, type Page } from '@playwright/test'
import { sources } from './panorama-server'
import { record } from './records'

export async function nextProject(
  page: Page,
  table: Locator,
  queries: readonly Record<string, unknown>[],
) {
  const mark = (title: string) =>
    table
      .getByRole('row')
      .filter({ hasText: title })
      .getByRole('gridcell', { name: /Story/ })
      .locator('svg')
  await expect(mark(record.title)).toBeVisible()
  const reads: string[] = []
  let fail!: () => void
  const held = new Promise<void>((resolve) => {
    fail = resolve
  })
  for (const { projectId } of sources) {
    await page.route(
      '/open/v1/projects/' + projectId + '/record-schema',
      async (route) => {
        reads.push(projectId)
        if (projectId === 'voyager' && reads.length === 1) {
          await held
          await route.fulfill({ status: 503 })
        } else await route.fallback()
      },
    )
  }

  await table.press('Control+End')
  await expect
    .poll(() => queries.some((q) => q.cursor === 'next+page'))
    .toBe(true)
  await expect(table).toHaveAttribute('aria-rowcount', '52')
  await table.press('Control+End')
  await expect(table.getByText('Launch 51', { exact: true })).toBeVisible()
  await expect.poll(() => reads).toEqual(['voyager'])
  await expect(mark('Launch 49')).toBeVisible()
  fail()
  const retry = page.getByRole('button', { name: 'Try again', exact: true })
  await expect(retry).toBeVisible()
  await expect(mark('Launch 49')).toBeVisible()
  await expect(mark('Launch 51')).toHaveCount(0)
  await retry.click()
  await expect(mark('Launch 51')).toBeVisible()
  await expect(retry).toHaveCount(0)
  expect(reads).toEqual(['voyager', 'voyager'])
}
