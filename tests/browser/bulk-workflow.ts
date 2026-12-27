import { expect, type Locator, type Page } from '@playwright/test'
import type { components } from '../../packages/transport/src/contract'
import { openDialog } from './list-page'
import { serveList } from './record-list'
import { member } from './session'

type Api = components['schemas']
const button = (scope: Locator, name: string) =>
  scope.getByRole('button', { name, exact: true })
const node = { id: 'review', name: 'Review' }
const returnTo = { id: 'design', name: 'Design' }
const reason = 'Check the source files'
const message = 'Tell the release team first'

async function nodeRequests(
  page: Page,
  items: Api['RecordBatchNodeActionItem'][],
) {
  const calls: Api['RecordBatchNodeActionInput'][] = []
  const path = '/open/v1/projects/apollo/records/batch-node-action:'
  const hash = 'e'.repeat(64)
  await page.route(path + '{preview,apply}', async (route) => {
    const request = route.request()
    const input = request.postDataJSON() as Api['RecordBatchNodeActionInput']
    expect(request.headers()['x-csrf-token']).toBe(member.csrfToken)
    calls.push(input)
    if (request.url().endsWith(':preview')) {
      expect(input).toEqual({ expectedConfigRevision: 1, items })
      await route.fulfill({
        json: {
          configRevision: 1,
          canApply: true,
          previewHash: hash,
          items: items.map(({ id }) => ({ id, allowed: true })),
        } satisfies Api['RecordBatchUpdatePreview'],
      })
      return
    }
    expect(request.headers()['idempotency-key']).toBeTruthy()
    expect(input).toEqual({
      expectedConfigRevision: 1,
      items,
      previewHash: hash,
    })
    await route.fulfill({
      status: 202,
      json: {
        id: '01981f3e-7b52-7d3a-9c42-000000000abc',
        acceptedAt: '2026-12-03T09:00:00Z',
      } satisfies Api['RecordNodeIntentReceipt'],
    })
  })
  return calls
}

// Only the workflow of an item knows the message of a node.
async function nodeFlows(
  page: Page,
  items: readonly Api['RecordBatchNodeActionItem'][],
) {
  for (const { id, attempt, revision } of items)
    await page.route(
      '/open/v1/projects/apollo/records/' + id + '/node-flow',
      (route) =>
        route.fulfill({
          json: {
            recordId: id,
            workflowId: 'story',
            status: 'open',
            state: 'active',
            nodeFlow: {
              startNodeId: returnTo.id,
              nodes: [
                { ...returnTo, completion: 'any' },
                { ...node, completion: 'any', completionTips: message },
              ],
              edges: [{ from: returnTo.id, to: node.id }],
            },
            forms: {},
            nodes: [
              {
                nodeId: node.id,
                attempt,
                state: 'active',
                confirmedMemberIds: [],
                assigneeIds: ['me'],
                submissionRevision: revision,
              },
            ],
            attempts: [],
            hasOlderAttempts: false,
          },
        }),
    )
}

export async function workflowChanges(page: Page) {
  const { state } = await serveList(page)
  await page.setViewportSize({ width: 1440, height: 900 })
  const [first, story, , second] = state.rows
  if (!first || !story || !second) throw new Error('LIST_SHORT')
  const items = [first, second].map(
    ({ id }, index): Api['RecordBatchNodeActionItem'] => {
      const revision = (index === 0 ? 'a' : 'b').repeat(64)
      const attempt = index + 1
      const shared = { node, attempt, revision, allowed: true }
      state.nodeTargets.set(id, [
        { ...shared, action: 'confirm' },
        { ...shared, action: 'return', returnTo },
      ])
      return {
        id,
        attempt,
        revision,
        nodeId: node.id,
        action: 'return',
        targetNodeId: returnTo.id,
        reason,
      }
    },
  )
  const calls = await nodeRequests(page, items)
  await nodeFlows(page, items)
  await page.goto('/s/design/p/apollo/m/story', { waitUntil: 'commit' })
  const grid = page.getByRole('grid', { name: 'Work items' })
  const row = (title: string) =>
    grid.getByRole('row').filter({
      has: page.getByRole('rowheader', { name: title, exact: true }),
    })
  const check = (title: string) =>
    row(title).getByRole('checkbox', { name: /^Select/ })
  const bar = page.getByRole('toolbar', { name: 'Bulk actions' })
  const dialog = openDialog(page)
  const review = button(dialog, 'Review changes')
  const apply = button(dialog, 'Apply changes')
  await expect(row(first.title)).toBeVisible({ timeout: 20_000 })
  for (const { title } of [first, story, second]) await check(title).click()

  await button(bar, 'Change status').click()
  await expect(dialog).toContainText('Use node actions for these items.')
  await expect(
    dialog.getByRole('combobox', { name: 'New status' }),
  ).toContainText('In progress')
  await review.click()
  await expect(dialog).toContainText('2 items will stay unchanged')
  expect(state.batches).toEqual([])
  const change = { id: story.id, revision: story.revision, status: 'doing' }
  expect(state.previews).toEqual([[change]])
  await apply.click()
  await expect(row(story.title)).toContainText('In progress')
  expect(state.batches).toEqual([[change]])
  await expect(check(story.title)).not.toBeChecked()
  await expect(check(first.title)).toBeChecked()
  await expect(check(second.title)).toBeChecked()

  await button(bar, 'Act on nodes').click()
  const action = dialog.getByRole('combobox', { name: 'Node action' })
  await expect(action).toBeFocused()
  await action.click()
  await page.getByRole('option', { name: 'Confirm Review' }).click()
  await expect(dialog).toContainText(message)
  await action.click()
  await page.getByRole('option', { name: 'Send Review back to Design' }).click()
  await expect(dialog).not.toContainText(message)
  const explanation = dialog.getByRole('textbox', {
    name: 'Reason for sending back',
  })
  await review.click()
  await expect(explanation).toBeFocused()
  await expect(dialog).toContainText('Explain why these items should go back')
  expect(calls).toHaveLength(0)
  await explanation.fill(reason)
  await review.click()
  await expect(apply).toBeEnabled()
  expect(calls).toHaveLength(1)
  await button(dialog, 'Back').click()
  await expect(explanation).toHaveValue(reason)
  await review.click()
  await apply.click()
  await expect(
    page.getByRole('region', { name: 'Notifications' }),
  ).toContainText('Node actions submitted. Check the workflow for the result.')
  expect(calls).toHaveLength(3)
  await expect(check(first.title)).not.toBeChecked()
  await expect(check(second.title)).not.toBeChecked()
}
