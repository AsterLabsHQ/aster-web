import { expect, type Locator, type Page } from '@playwright/test'
import { openForm } from './form-parts'

export const metricPictures = ['kinds', 'extremes'] as const

export async function metricPicture(
  page: Page,
  book: string,
  state: (typeof metricPictures)[number],
  theme: string,
  density: string,
  locale: string,
  ready: (scope: Locator) => Promise<void>,
) {
  await page.setViewportSize({
    width: 932,
    height: state === 'kinds' ? 1640 : 1360,
  })
  const scope = await openForm(
    page,
    book,
    'metricchart--' + state,
    theme,
    density,
    locale,
  )
  await ready(scope)
  const plots = scope.getByRole('img')
  await expect(plots).toHaveCount(state === 'kinds' ? 5 : 4)
  for (const plot of await plots.all())
    await expect(plot.locator('path').first()).toBeAttached()
  await page.mouse.move(0, 0)
  return scope
}
