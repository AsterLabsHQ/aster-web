import { expect, type Locator, type Page } from '@playwright/test'
import { openForm } from './form-parts'

export const markdownPictures = ['comment', 'states', 'narrow'] as const

async function open(
  page: Page,
  book: string,
  story: 'comment' | 'states' | 'hostile',
  theme?: string,
  density?: string,
  locale?: string,
) {
  const id = 'markdown-text--' + story
  const root = await openForm(page, book, id, theme, density, locale)
  await page.evaluate(() => document.fonts.ready)
  return root
}

export async function markdownPicture(
  page: Page,
  book: string,
  state: (typeof markdownPictures)[number],
  theme: string,
  density: string,
  locale: string,
  ready?: (scope: Locator) => Promise<void>,
) {
  const width = state === 'narrow' ? 320 : 560
  await page.setViewportSize({ width, height: 900 })
  const story = state === 'comment' ? 'comment' : 'states'
  const root = await open(page, book, story, theme, density, locale)
  await ready?.(root)
  // The scroll bars add their space after the first measurement.
  if (story === 'states')
    for (const index of [0, 1])
      await expect(page.getByRole('group').nth(index)).toHaveAttribute(
        'data-has-overflow-x',
      )
  const height = await root.evaluate((el) =>
    Math.ceil(el.getBoundingClientRect().bottom),
  )
  await page.setViewportSize({ width, height })
  await page.mouse.move(0, 0)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    width,
  )
  return root
}

const scrolled = (part: Locator) => part.evaluate((el) => el.scrollLeft)

async function sideways(page: Page, book: string) {
  await page.setViewportSize({ width: 560, height: 900 })
  await open(page, book, 'states')
  const code = page.getByRole('group', { name: 'Code', exact: true })
  const tables = page.getByRole('group', { name: 'Table', exact: true })
  const text = page.getByText('Finished task')
  const before = await text.boundingBox()
  for (const part of [code, tables.first()]) {
    await expect(part).toHaveAttribute('tabindex', '0')
    await part.focus()
    await page.keyboard.press('ArrowRight')
    await expect.poll(() => scrolled(part)).toBeGreaterThan(0)
  }
  await expect(tables.last()).toHaveAttribute('tabindex', '-1')
  expect((await text.boundingBox())?.x).toBe(before?.x)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    560,
  )
}

async function links(page: Page, book: string) {
  await open(page, book, 'comment')
  const link = page.getByRole('link', { name: 'benchmark report' })
  await expect(link).toHaveAttribute(
    'href',
    'https://aster.example/reports/export-v24',
  )
  await expect(link).toHaveAttribute('target', '_blank')
  await expect(link).toHaveAttribute('rel', 'noopener noreferrer nofollow')
  await expect(page.getByRole('link')).toHaveCount(1)
}

async function tasks(page: Page, book: string) {
  await open(page, book, 'comment')
  const items = page
    .getByRole('listitem')
    .filter({ hasText: /^(Done|Not done)/ })
  await expect(items).toHaveText([/^Done/, /^Done/, /^Not done/])
  await expect(page.getByRole('checkbox')).toHaveCount(0)
  const copied = await items.first().evaluate((item) => {
    const all = getSelection()
    all?.selectAllChildren(item)
    return all?.toString()
  })
  expect(copied).not.toContain('Done')
}

async function hostile(page: Page, book: string) {
  const foreign: string[] = []
  page.on('request', (request) => {
    if (new URL(request.url()).origin !== new URL(book).origin)
      foreign.push(request.url())
  })
  const root = await open(page, book, 'hostile')
  await expect(root.getByText('onerror', { exact: false })).toBeVisible()
  await expect(root.locator('img, script, svg, b')).toHaveCount(0)
  const link = root.getByRole('link')
  await expect(link).toHaveCount(1)
  await expect(link).toHaveAttribute('href', 'https://tracker.example/b.png')
  await expect(page).not.toHaveTitle('hacked')
  expect(foreign).toEqual([])
}

export const markdownFlows = { sideways, links, tasks, hostile }
