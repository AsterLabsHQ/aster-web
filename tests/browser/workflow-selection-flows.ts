import { expect, type Locator, type Page } from '@playwright/test'
import { serveCreating } from './creates'
import { serveDefinition } from './project-definitions'
import { serveRecord } from './records'

const firstPage = { timeout: 20_000 }
const button = (scope: Page | Locator, name: string) =>
  scope.getByRole('button', { name, exact: true })
const picker = (scope: Locator, name: string) =>
  scope.getByRole('combobox', { name, exact: true })

async function choose(page: Page, scope: Locator, field: string, name: string) {
  await picker(scope, field).click()
  await page.getByRole('option', { name, exact: true }).click()
  await expect(page.getByRole('listbox')).toHaveCount(0)
}

const workflows = [
  { id: 'default', name: 'Default' },
  { id: 'fast', name: 'Fast track' },
]
const urgent = { fieldId: 'urgent', equals: true }
const high = { fieldId: 'risk', equals: 'high' }

async function orders(page: Page) {
  const state = await serveDefinition(page)
  const story = state.draft.types[0]
  if (!story) throw new Error('Story missing')
  state.businessLines.push({
    id: 'local',
    name: 'Retail',
    routingKey: 'shop',
    position: 0,
    active: true,
    effectiveActive: true,
  })
  state.draft.fields.push(
    { id: 'urgent', key: 'urgent', kind: 'boolean', name: 'Urgent' },
    {
      id: 'risk',
      key: 'risk',
      kind: 'select',
      name: 'Risk',
      options: [
        { id: 'low', label: 'Low' },
        { id: 'high', label: 'High', color: 'pink' },
      ],
    },
  )
  story.fieldBindings.push({ fieldId: 'urgent' }, { fieldId: 'risk' })
  story.workflowIds.push('fast')
  story.defaultWorkflowId = 'default'
  state.draft.workflows.push({
    id: 'fast',
    key: 'fast',
    name: 'Fast track',
    initialStatusId: 'open',
    statuses: [{ id: 'open', name: 'Open', category: 'todo' }],
    transitions: [],
  })
  await page.goto('/s/design/p/apollo/settings', { waitUntil: 'commit' })
  const opener = button(page, 'Edit “Story”')
  await opener.click(firstPage)
  const dialog = page.getByRole('dialog', { name: 'Edit “Story”' })
  const first = dialog.getByRole('group', { name: 'Rule 1', exact: true })
  const second = dialog.getByRole('group', { name: 'Rule 2', exact: true })
  await button(dialog, 'Add rule').click()
  await expect(picker(first, 'Use workflow')).toBeFocused()
  await choose(page, first, 'Business line', 'Retail')
  await button(first, 'Add condition').click()
  await expect(picker(first, 'Field for Rule 1, condition 2')).toBeFocused()
  await choose(page, first, 'Value for Rule 1, condition 2', 'High')
  await button(dialog, 'Add rule').click()
  await button(second, 'Remove “Rule 2, condition 1”').click()
  await button(dialog, 'Save').click()
  await expect(dialog).toContainText('Check rule 2')
  expect(state.revision).toBe(0)
  await button(second, 'Add condition').click()
  await choose(page, second, 'Value for Rule 2, condition 1', 'No')
  await button(dialog, 'Move Rule 2').press('ArrowUp')
  await expect(picker(first, 'Value for Rule 1, condition 1')).toHaveText('No')
  await expect(picker(second, 'Business line')).toContainText('Retail')
  await expect(picker(dialog, 'Otherwise')).toContainText('Default')

  // Another administrator saved a different decision before the first save.
  story.workflowSelectionRules = [
    { id: 'other', workflowId: 'fast', conditions: [high] },
  ]
  story.actionPolicy = { create: { projectEditors: true } }
  state.revision += 1
  await button(dialog, 'Save').click()
  const saved = dialog.getByRole('group', {
    name: 'Workflow rules in the latest draft',
  })
  await expect(saved).toContainText('Risk is High → Fast track')
  await expect(picker(second, 'Value for Rule 2, condition 2')).toContainText(
    'High',
  )
  await button(dialog, 'Save').click()
  expect(state.revision).toBe(1)
  await button(saved, 'Keep my rules').click()
  await button(dialog, 'Save').click()
  await expect(dialog).toHaveCount(0)
  await expect(opener).toBeFocused()
  expect(state.draft.types[0]).toEqual({
    ...story,
    workflowSelectionRules: [
      {
        id: expect.any(String),
        workflowId: 'fast',
        conditions: [{ ...urgent, equals: false }],
      },
      {
        id: expect.any(String),
        workflowId: 'fast',
        businessLineKey: 'shop',
        conditions: [urgent, high],
      },
    ],
  })
  await button(page, 'Review and publish').click()
  const review = page.getByRole('dialog', { name: 'Publish changes' })
  await button(review, 'Publish').click()
  await expect(review).toHaveCount(0)
  expect(state.published.types[0]).toEqual(state.draft.types[0])
}

async function creates(page: Page) {
  await serveRecord(page)
  const state = await serveCreating(page)
  const selection = {
    workflows,
    defaultWorkflowId: 'default',
    workflowSelectionRules: [
      { id: 'quick', workflowId: 'fast', conditions: [urgent] },
    ],
  }
  state.forms.story = { ...state.forms.story, ...selection }
  await page.goto('/s/design/p/apollo', { waitUntil: 'commit' })
  await button(page, 'New item').click(firstPage)
  const dialog = page.getByRole('dialog', { name: 'New Story' })
  await dialog
    .getByRole('textbox', { name: 'Title', exact: true })
    .fill('Reopen store')
  await choose(page, dialog, 'Urgent (optional)', 'Yes')
  await dialog
    .getByRole('textbox', { name: 'Reason', exact: true })
    .fill('Launch')
  await button(dialog, 'Create').click()
  await expect(dialog).toHaveCount(0)
  expect(state.seen[0]?.body).toEqual({
    typeId: 'story',
    title: 'Reopen store',
    expectedConfigRevision: 7,
    values: { urgent: true, reason: 'Launch' },
  })
}

async function changesLine(page: Page) {
  await serveRecord(page)
  const state = await serveCreating(page)
  const option = (id: string, name: string) => ({
    id,
    name,
    position: 0,
    active: true,
    effectiveActive: true,
  })
  const businessLine = {
    createMode: 'required',
    directoryRevision: 5,
    options: [option('east', 'East')],
  }
  const settings = {
    businessLine,
    workflows,
    defaultWorkflowId: 'default',
    workflowSelectionRules: [
      {
        id: 'quick',
        workflowId: 'fast',
        businessLineKey: 'shop',
      },
    ],
  }
  state.forms.story = { ...state.forms.story, ...settings }
  await page.goto('/s/design/p/apollo', { waitUntil: 'commit' })
  await button(page, 'New item').click(firstPage)
  const dialog = page.getByRole('dialog', { name: 'New Story' })
  const title = dialog.getByRole('textbox', { name: 'Title', exact: true })
  await title.fill('Delivery')
  await choose(page, dialog, 'Business line', 'East')
  businessLine.directoryRevision += 1
  businessLine.options = [option('west', 'West')]
  state.refuse = { status: 409, code: 'stale_business_line_directory_revision' }
  await button(dialog, 'Create').click()
  await expect(dialog).toContainText('You chose “East”')
  await expect(title).toHaveValue('Delivery')
  expect(state.seen[0]?.body).toMatchObject({
    businessLineId: 'east',
    expectedBusinessLineDirectoryRevision: 5,
  })
  await choose(page, dialog, 'Business line', 'West')
  await button(dialog, 'Create').click()
  await expect(dialog).toHaveCount(0)
  expect(state.seen[1]?.body).toEqual({
    typeId: 'story',
    title: 'Delivery',
    expectedConfigRevision: 7,
    businessLineId: 'west',
    expectedBusinessLineDirectoryRevision: 6,
  })
  expect(state.seen[1]?.key).not.toBe(state.seen[0]?.key)
}

export const workflowSelectionFlows = [
  ['an administrator orders workflows for new items', 'admin', orders],
  ['a new item leaves the workflow choice to the project', 'editor', creates],
  [
    'a new item keeps its input across a business line conflict',
    'editor',
    changesLine,
  ],
] as const
