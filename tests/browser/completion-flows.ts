import { expect, type Locator, type Page } from '@playwright/test'
import { serveNodes } from './node-flows'
import { serveDefinition } from './project-definitions'
import { serveMyWork } from './my-work'
import { record, recordPath } from './records'

const message = 'Review the file.\nCheck the approval.'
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
  const tip = dialog.getByRole('textbox', { name: 'Message before completion' })
  await expect(dialog).toContainText(
    'People see this message before they complete the node.',
  )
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

async function checkTip(dialog: Locator) {
  await expect(dialog).toHaveAccessibleDescription(message.replace('\n', ' '))
  const tip = dialog.getByText(message, { exact: true })
  await expect(tip).toBeVisible()
  expect(await tip.innerText()).toBe(message)
}

async function finish(page: Page) {
  const server = await serveNodes(page, { completionTips: message })
  await page.goto(recordPath, { waitUntil: 'commit' })
  const main = page.getByRole('main')
  await main.getByRole('button', { name: 'Complete node' }).click(firstPage)
  const dialog = page.getByRole('dialog', { name: 'Complete Review' })
  await checkTip(dialog)
  await expect(
    dialog.getByRole('combobox', { name: 'Your conclusion' }),
  ).toBeFocused()
  expect(server.sent).toHaveLength(0)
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
  await checkTip(dialog)
  await expect(dialog.getByRole('textbox', { name: 'Comment' })).toHaveValue(
    'Ready',
  )
  await send.click()
  await expect(dialog).toHaveCount(0)
  await expect(
    main.getByRole('tab', { name: 'Build', selected: true }),
  ).toBeVisible(firstPage)
  expect(server.sent[1]).toEqual(server.sent[0])
  expect(server.sent[1]?.body).toMatchObject({
    action: 'confirm',
    conclusionId: 'pass',
    overallConclusionId: 'pass',
    comment: 'Ready',
  })
}

async function inMyWork(page: Page) {
  const server = await serveNodes(page, {
    completionTips: message,
    conclusion: undefined,
  })
  await serveMyWork(page, server.detail)
  await page.setViewportSize({ width: 1200, height: 720 })
  await page.goto('/my-work', { waitUntil: 'commit' })
  await page
    .getByRole('main')
    .getByRole('link')
    .filter({ hasText: record.title })
    .click(firstPage)
  const drawer = page.getByRole('dialog', { name: 'STORY-42 ' + record.title })
  const complete = drawer.getByRole('button', { name: 'Complete node' })
  await complete.press('Enter')
  const dialog = page.getByRole('alertdialog', { name: 'Complete Review?' })
  await checkTip(dialog)
  const confirm = dialog.getByRole('button', { name: 'Complete node' })
  await expect(confirm).toBeFocused()
  await dialog.getByRole('button', { name: 'Cancel' }).click()
  await expect(dialog).toHaveCount(0)
  await expect(complete).toBeFocused()
  await expect(complete).toBeInViewport()
  expect(server.sent).toHaveLength(0)
  await complete.click()
  await checkTip(dialog)
  server.refuse = { status: 503, code: 'unavailable' }
  await confirm.click()
  await expect(dialog.getByRole('alert')).toBeVisible()
  await checkTip(dialog)
  await confirm.click()
  await expect(dialog).toHaveCount(0)
  await expect(
    drawer.getByRole('tab', { name: 'Build', selected: true }),
  ).toBeVisible(firstPage)
  expect(server.sent).toHaveLength(2)
  expect(server.sent[1]).toEqual(server.sent[0])
  expect(server.sent[0]?.body).toEqual({
    action: 'confirm',
    revision: expect.any(String),
    attempt: 1,
  })
}

async function forOwners(page: Page) {
  const server = await serveNodes(page, {
    completionTips: message,
    conclusion: undefined,
  })
  const review = server.nodes.find((node) => node.nodeId === 'review')
  if (!review) throw new Error('Review missing')
  Object.assign(review, { canSubmit: false, canSubmitOverride: true })
  await page.goto(recordPath, { waitUntil: 'commit' })
  const main = page.getByRole('main')
  const more = main.getByRole('button', { name: 'More node actions' })
  await more.click(firstPage)
  await page.getByRole('menuitem', { name: 'Send back' }).click()
  const back = page.getByRole('dialog', { name: 'Send Review back' })
  await expect(back).toHaveAccessibleDescription(
    'The item goes back to a node, and those after it start again.',
  )
  await page.keyboard.press('Escape')
  await expect(more).toBeFocused()
  await more.click()
  await page.getByRole('menuitem', { name: 'Complete for the owners' }).click()
  const dialog = page.getByRole('dialog', {
    name: 'Complete Review for its owners',
  })
  await checkTip(dialog)
  expect(server.sent).toHaveLength(0)
  await dialog
    .getByRole('textbox', { name: 'Reason' })
    .fill('Reviewed together')
  await dialog.getByRole('button', { name: 'Complete node' }).click()
  await expect(dialog).toHaveCount(0)
  expect(server.sent[0]?.body).toMatchObject({
    action: 'override_confirm',
    reason: 'Reviewed together',
  })
}

async function direct(page: Page) {
  const server = await serveNodes(page, { conclusion: undefined })
  await page.goto(recordPath, { waitUntil: 'commit' })
  const main = page.getByRole('main')
  await main.getByRole('button', { name: 'Complete node' }).click(firstPage)
  await expect(
    main.getByRole('tab', { name: 'Build', selected: true }),
  ).toBeVisible(firstPage)
  expect(server.sent).toHaveLength(1)
  expect(server.sent[0]?.body.action).toBe('confirm')
}

export const completionFlows = [
  [
    'an administrator changes and clears a completion message',
    'admin',
    editTip,
  ],
  [
    'a completion tip opens above the conclusions and stays on refusal',
    'editor',
    finish,
  ],
  [
    'a tip alone asks for confirmation in the My work drawer',
    'editor',
    inMyWork,
  ],
  [
    'a menu override shows the completion tip with the reason',
    'editor',
    forOwners,
  ],
  ['a node without questions or a tip completes in one step', 'editor', direct],
] as const
