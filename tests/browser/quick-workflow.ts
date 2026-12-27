import { expect, type Page } from '@playwright/test'
import type { components } from '../../packages/transport/src/contract'
import { button, pick, row, selectionBar } from './list-page'
import { serveList } from './record-list'
import { record } from './records'

async function start(page: Page, title: string) {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/s/design/p/apollo/m/story', { waitUntil: 'commit' })
  await pick(page, title).click({ timeout: 20_000 })
  await button(selectionBar(page), 'Mark done').click()
  return page.getByRole('dialog', { name: 'Mark done' })
}

export async function finishForm(page: Page) {
  const { state, item } = await serveList(page)
  item.record.status = 'doing'
  const dialog = await start(page, item.record.title)
  const reason = dialog.getByRole('textbox', { name: 'Reason' })
  await expect(reason).toBeVisible()
  await button(dialog, 'Review changes').click()
  await expect(reason).toBeFocused()
  expect(state.previews).toEqual([])
  expect(state.batches).toEqual([])
  await reason.fill('Approved by the team')
  await button(dialog, 'Review changes').click()
  const apply = button(dialog, 'Apply changes')
  await expect(apply).toBeEnabled()
  expect(state.previews).toEqual([
    [
      {
        id: item.record.id,
        revision: item.record.revision,
        status: 'closed',
        transitionValues: { reason: 'Approved by the team' },
      },
    ],
  ])
  expect(state.batches).toEqual([])
  await apply.click()
  await expect(row(page, item.record.title)).toContainText('Closed')
  expect(state.batches).toEqual(state.previews)
}

export async function chooseFinish(page: Page) {
  const { state } = await serveList(page)
  const [first] = state.rows
  if (!first) throw Error('LIST_SHORT')
  state.rows = [first]
  first.hasNewWorkflowVersion = true
  const { id, title, revision, status } = first
  const path = '/open/v1/projects/apollo/records/'
  const transitions = [
    ...record.workflow.transitions,
    { from: status, to: 'resolved' },
  ]
  await page.route(path + id, (route) =>
    route.fulfill({
      json: {
        ...record,
        id,
        title,
        revision,
        status,
        hasNewWorkflowVersion: true,
        workflow: {
          ...record.workflow,
          statuses: [
            ...record.workflow.statuses,
            { id: 'resolved', name: 'Resolved', category: 'done' },
          ],
          transitions,
        },
        flowTransitions: transitions,
      },
    }),
  )
  await page.route(path + 'batch-transition:targets', (route) =>
    route.fulfill({
      json: {
        configRevision: 1,
        items: [
          {
            id,
            status,
            batchAllowed: true,
            targets: [
              { status: 'closed', allowed: true },
              { status: 'resolved', allowed: true },
            ],
          },
        ],
      } satisfies components['schemas']['RecordTransitionTargets'],
    }),
  )
  const dialog = await start(page, title)
  const choice = dialog.getByRole('combobox', { name: 'New status' })
  await expect(choice).toBeFocused()
  await choice.click()
  await expect(page.getByRole('option')).toHaveText(['Closed', 'Resolved'])
  await page.getByRole('option', { name: 'Closed' }).click()
  expect(state.previews).toEqual([])
  await button(dialog, 'Review changes').click()
  await expect(button(dialog, 'Apply changes')).toBeEnabled()
  expect(state.previews).toEqual([[{ id, revision, status: 'closed' }]])
  await button(dialog, 'Cancel').click()
  await expect(pick(page, title)).toBeChecked()
  expect(state.batches).toEqual([])
}
