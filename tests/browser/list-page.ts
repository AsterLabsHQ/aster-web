import type { Locator, Page } from '@playwright/test'

export const button = (scope: Page | Locator, name: string | RegExp) =>
  scope.getByRole('button', { name, exact: typeof name === 'string' })
export const table = (page: Page) =>
  page.getByRole('grid', { name: 'Work items' })
export const row = (page: Page, name: string) =>
  table(page)
    .getByRole('row')
    .filter({ has: page.getByRole('rowheader', { name, exact: true }) })
export const pick = (page: Page, name: string) =>
  row(page, name).getByRole('checkbox', { name: /^Select/ })
export const selectionBar = (page: Page) =>
  page.getByRole('toolbar', { name: 'Bulk actions' })
export const story = (number: number) => 'Story number ' + String(number)
