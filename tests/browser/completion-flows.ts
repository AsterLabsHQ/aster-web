import { expect, type Page } from '@playwright/test'
import { serveNodes } from './node-flows'
import { serveDefinition } from './project-definitions'
import { recordPath } from './records'

const message = 'Send the approval to the project lead.'
const firstPage = { timeout: 20_000 }

async function editTip(page: Page) {
  const state = await serveDefinition(page)
  state.draft.workflows.push({
    id: 'delivery',
    key: 'delivery',
    name: 'Delivery',
    initialStatusId: 'open',
    statuses: [],
    transitions: [],
    nodeFlow: {
      startNodeId: 'plan',
      inProgressStatusId: '',
      completedStatusId: '',
      nodes: [{ id: 'plan', name: 'Plan', assigneeMode: 'direct' }],
      edges: [],
    },
  })
  await page.goto('/s/design/p/apollo/settings?section=workflows', {
    waitUntil: 'commit',
  })
  await page
    .getByRole('button', { name: 'Nodes of “Delivery”' })
    .click(firstPage)
  const edit = page
    .getByRole('tabpanel')
    .getByRole('button', { name: 'Edit', exact: true })
  await edit.click()
  const dialog = page.getByRole('dialog', { name: 'Edit “Plan”' })
  const tip = dialog.getByRole('textbox', { name: 'Message after completion' })
  await tip.fill(message)
  const latest = state.draft.workflows.at(-1)?.nodeFlow?.nodes[0]
  if (!latest) throw new Error('Plan missing')
  Object.assign(latest, {
    completionTips: 'Notify the team.',
    otherSetting: true,
  })
  state.revision += 1
  const save = dialog.getByRole('button', { name: 'Save', exact: true })
  await save.click()
  await expect(dialog).toContainText('Notify the team.')
  await expect(tip).toHaveValue(message)
  await save.click()
  await expect(dialog).toHaveCount(0)
  await expect(edit).toBeFocused()
  expect(state.draft.workflows.at(-1)?.nodeFlow?.nodes[0]).toMatchObject({
    completionTips: message,
    otherSetting: true,
  })
  await edit.click()
  await expect(tip).toHaveValue(message)
  await tip.clear()
  await save.click()
  await expect(dialog).toHaveCount(0)
  expect(state.draft.workflows.at(-1)?.nodeFlow?.nodes[0]).not.toHaveProperty(
    'completionTips',
  )
}

async function finish(page: Page) {
  const server = await serveNodes(page, message)
  await page.goto(recordPath, { waitUntil: 'commit' })
  const main = page.getByRole('main')
  const notice = main.getByRole('region', { name: 'Review completed' })
  await main.getByRole('button', { name: 'Complete node' }).click(firstPage)
  const dialog = page.getByRole('dialog', { name: 'Complete Review' })
  for (const name of ['Your conclusion', 'Overall conclusion']) {
    await dialog.getByRole('combobox', { name }).click()
    await page.getByRole('option', { name: 'Approved' }).click()
    await expect(page.getByRole('listbox')).toHaveCount(0)
  }
  await dialog.getByRole('textbox', { name: 'Comment' }).fill('Ready')
  const send = dialog.getByRole('button', { name: 'Submit' })
  server.refuse = { status: 503, code: 'unavailable' }
  await send.click()
  await expect(dialog.getByRole('alert')).toBeVisible()
  await expect(page.getByText(message)).toHaveCount(0)
  await send.click()
  await expect(notice).toHaveText(
    /Review completed.*Send the approval to the project lead\./,
    firstPage,
  )
  expect(server.nodes.find((one) => one.nodeId === 'review')?.state).toBe(
    'completed',
  )
  await notice.getByRole('button', { name: 'Close' }).click()
  await expect(notice).toHaveCount(0)
  await page.reload({ waitUntil: 'commit' })
  await expect(main.getByRole('tab', { name: 'Build' })).toHaveAttribute(
    'aria-selected',
    'true',
    firstPage,
  )
  await expect(page.getByText(message)).toHaveCount(0)
}

export const completionFlows = [
  [
    'an administrator changes and clears a completion message',
    'admin',
    editTip,
  ],
  [
    'a completed node shows its message once after confirmation',
    'editor',
    finish,
  ],
] as const
