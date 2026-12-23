import { expect, type Locator, type Page } from '@playwright/test'
import { openForm } from './form-parts'
import { settled } from './settled'
import { holdReply, reply } from './story-reply'

export const confirmPictures = ['primary', 'destructive', 'failing'] as const

async function focused(control: Locator) {
  await expect(control).toBeFocused()
  await expect(control).toBeInViewport({ ratio: 1 })
}

async function start(
  page: Page,
  book: string,
  state: (typeof confirmPictures)[number],
  theme = 'light',
  density = 'comfortable',
  locale = 'en',
) {
  const scope = await openForm(
    page,
    book,
    'confirm-dialog--' + state,
    theme,
    density,
    locale,
  )
  const trigger = scope.getByRole('button')
  await expect(trigger).toBeVisible()
  await trigger.press('Enter')
  const dialog = scope.getByRole('alertdialog')
  await expect(dialog).toBeVisible()
  await settled(dialog)
  const cancel = dialog.getByRole('button').first()
  const confirm = dialog.getByRole('button').last()
  await focused(state === 'destructive' ? cancel : confirm)
  return { scope, dialog, trigger, cancel, confirm }
}

export async function confirmPicture(
  page: Page,
  book: string,
  state: (typeof confirmPictures)[number],
  theme: string,
  density: string,
  locale: string,
) {
  await page.setViewportSize({ width: 500, height: 360 })
  const { scope, dialog, confirm } = await start(
    page,
    book,
    state,
    theme,
    density,
    locale,
  )
  if (state === 'failing') {
    await confirm.press('Enter')
    await expect(dialog.getByRole('alert')).toBeVisible()
    await focused(confirm)
  }
  return scope
}

async function primary(page: Page, book: string) {
  const { dialog, trigger, cancel, confirm } = await start(
    page,
    book,
    'primary',
  )
  await expect(dialog).toHaveAccessibleName('Publish release notes?')
  await expect(dialog).toHaveAccessibleDescription(/Everyone in the project/)
  await expect(confirm).toHaveAccessibleName('Publish')
  await page.mouse.click(5, 5)
  await expect(dialog).toBeVisible()
  await confirm.press('Tab')
  await focused(cancel)
  await cancel.press('Escape')
  await expect(dialog).toBeHidden()
  await focused(trigger)
}

async function destructive(page: Page, book: string) {
  const { dialog, trigger, cancel, confirm } = await start(
    page,
    book,
    'destructive',
  )
  await expect(dialog).toHaveAccessibleName('Cancel this run?')
  await expect(cancel).toHaveAccessibleName('Keep running')
  await cancel.press('Enter')
  await expect(dialog).toBeHidden()
  await focused(trigger)
  await trigger.press('Enter')
  await focused(cancel)
  await cancel.press('Tab')
  await focused(confirm)
  await expect(confirm).toHaveAccessibleName('Cancel run')
  await confirm.press('Enter')
  await expect(dialog).toBeHidden()
  await focused(trigger)
}

async function failing(page: Page, book: string) {
  await holdReply(page)
  const { dialog, trigger, cancel, confirm } = await start(
    page,
    book,
    'failing',
  )
  await confirm.press('Enter')
  await expect(confirm).toHaveAccessibleName('Publishing')
  await expect(confirm).toHaveAttribute('aria-busy', 'true')
  await expect(confirm).toBeDisabled()
  await expect(cancel).toBeDisabled()
  await page.keyboard.press('Enter')
  await page.keyboard.press('Escape')
  await focused(confirm)
  await cancel.press('Enter')
  await expect(dialog).toBeVisible()
  await reply(page)
  await expect(dialog.getByRole('alert')).toHaveText(/Try again/)
  await expect(confirm).toBeEnabled()
  await confirm.press('Enter')
  await expect(dialog).toBeHidden()
  await focused(trigger)
}

export const confirmFlows = { primary, destructive, failing }
