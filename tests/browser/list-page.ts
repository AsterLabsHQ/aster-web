import type { Locator, Page } from '@playwright/test'

// A notice has the role of a dialog too, and can still be there when one opens.
export const openDialog = (page: Page, name?: string) =>
  page
    .getByRole('dialog', name === undefined ? {} : { name, exact: true })
    .and(page.locator(':not([data-toast])'))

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
