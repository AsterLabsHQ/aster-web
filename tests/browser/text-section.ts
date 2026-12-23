import { expect, type Locator, type Page } from '@playwright/test'
import { openForm } from './form-parts'

export const textPictures = ['rest', 'editing', 'states', 'narrow'] as const

export async function textPicture(
  page: Page,
  book: string,
  state: (typeof textPictures)[number],
  theme: string,
  density: string,
  locale: string,
  ready?: (scope: Locator) => Promise<void>,
) {
  const width = state === 'narrow' ? 320 : 480
  await page.setViewportSize({ width, height: 440 })
  const story = state === 'states' ? 'states' : 'rest'
  const id = 'text-section--' + story
  const root = await openForm(page, book, id, theme, density, locale)
  await page.evaluate(() => document.fonts.ready)
  await ready?.(root)
  if (state === 'editing') {
    await root.getByRole('button').first().click()
    await expect(page.locator('[data-composer-text]')).toBeFocused()
    // The caret blinks.
    await page.evaluate(() => {
      document.documentElement.style.caretColor = 'transparent'
    })
  }
  await page.mouse.move(0, 0)
  await ready?.(root)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    width,
  )
  return root
}
