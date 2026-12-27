import { expect, type Locator, type Page, type Route } from '@playwright/test'
import type { components } from '../../packages/transport/src/contract'
import { createForms } from './creates'
import { serveList } from './record-list'
import {
  record,
  recordForm,
  recordId,
  recordPath,
  serveRecord,
} from './records'
import { member } from './session'

type Api = components['schemas']
const project = '/open/v1/projects/apollo'
const path = project + '/records/' + recordId
const firstPage = { timeout: 20_000 }
const button = (scope: Locator, name: string) =>
  scope.getByRole('button', { name, exact: true })

async function choose(page: Page, more: Locator, name: string) {
  await more.press('Enter', firstPage)
  await page.getByRole('menuitem', { name, exact: true }).press('Enter')
  return page.getByRole('dialog', { name, exact: true })
}

function post(route: Route) {
  const request = route.request()
  expect(request.method()).toBe('POST')
  expect(request.headers()['x-csrf-token']).toBe(member.csrfToken)
  return request
}

async function copies(page: Page) {
  const { state } = await serveList(page)
  const title = 'Export the quarterly plan'
  const { effort: _, ...values } = record.values
  const copy = {
    ...record,
    values,
    id: '01981f3e-7b52-7d3a-9c41-3f2b6a1d5e91',
    displayCode: 'STORY-43',
    title,
  }
  const keys: (string | undefined)[] = []
  await page.route(path + ':copy', async (route) => {
    const request = post(route)
    keys.push(request.headers()['idempotency-key'])
    expect(request.postDataJSON()).toEqual({
      title,
      includeSubtasks: keys.length === 1,
    })
    if (keys.length === 1)
      return route.fulfill({
        status: 400,
        json: { code: 'copy_subtask_limit_exceeded', message: '' },
      })
    if (keys.length === 2) return route.abort('failed')
    return route.fulfill({
      status: 201,
      json: { item: copy, droppedFieldIds: ['effort', 'removed'] },
    })
  })
  const newPath = project + '/records/' + copy.id
  await page.route(newPath, (route) => route.fulfill({ json: copy }))
  await page.route(newPath + '/detail-form', (route) =>
    route.fulfill({ json: recordForm }),
  )
  for (const suffix of ['/comments*', '/history*'])
    await page.route(newPath + suffix, (route) =>
      route.fulfill({ json: { items: [] } }),
    )

  await page.goto('/s/design/p/apollo/m/story?record=' + recordId, {
    waitUntil: 'commit',
  })
  const more = button(page.getByRole('dialog', { name: record.title }), 'More')
  const dialog = await choose(page, more, 'Copy item')
  const field = dialog.getByRole('textbox', { name: 'Title' })
  await expect(field).toBeFocused()
  await expect(field).toHaveValue(record.title)
  await field.fill(title)
  const subtasks = dialog.getByRole('checkbox', { name: 'Copy subtasks' })
  await subtasks.click()
  const send = button(dialog, 'Copy item')
  await send.click()
  await expect(dialog).toContainText('up to 100 subtasks')
  await expect(field).toHaveValue(title)
  await expect(subtasks).toBeChecked()
  await subtasks.click()
  await send.click()
  await expect(dialog.getByRole('alert')).toHaveText(/connection|try again/i)
  await expect(field).toHaveValue(title)
  const reads = state.questions.length
  await send.click()
  await expect(dialog).toHaveCount(0)
  await expect(more).toBeFocused()
  expect(keys[0]).toBeTruthy()
  expect(keys[1]).toBeTruthy()
  expect(keys[1]).not.toEqual(keys[0])
  expect(keys[2]).toEqual(keys[1])
  const toast = page.locator('[data-toast]')
  await expect(toast).toContainText('Item copied')
  await expect(toast).toContainText('Effort')
  await expect(toast).toContainText('1')
  await expect(toast).not.toContainText('removed')
  await expect.poll(() => state.questions.length).toBeGreaterThan(reads)
  await button(toast, 'Open').click()
  await expect(page).toHaveURL('/s/design/p/apollo/r/' + copy.id)
  await expect(page.getByRole('heading', { level: 2 })).toHaveText(title)
}

const fields = [
  {
    id: 'estimate',
    key: 'estimate',
    name: 'Estimate points',
    kind: 'number',
    required: false,
  },
  { id: 'reason', key: 'reason', name: 'Reason', kind: 'text', required: true },
] as const
const targetFields = fields.map((field) => ({ ...field, readOnly: false }))
const flow = { id: 'review', name: 'Review process' }
const status = {
  id: 'ready',
  name: 'Ready for review',
  category: 'todo' as const,
  archiveOnEnter: false,
}
const workflow = { initialStatusId: status.id, statuses: [status] }
const mapping = { sourceFieldId: 'effort', targetFieldId: 'estimate' }
const reason = 'Confirm the dates'

async function changes(page: Page) {
  const { state, changeBehind, holdChanges } = await serveRecord(page)
  const sourceFields = recordForm.fields.filter(({ id }) => id === 'effort')
  changeBehind({ values: { effort: 90 } })
  const originalRevision = state.record.revision
  const changed = () => state.record.typeId === 'task'
  await page.route(path + '/detail-form', (route) =>
    route.fulfill({
      json: {
        ...recordForm,
        typeId: state.record.typeId,
        recordRevision: state.record.revision,
        fields: changed() ? targetFields : sourceFields,
        lifecycleActions: ['changeType'],
      },
    }),
  )
  await page.route(project + '/record-types/task/create-form', (route) =>
    route.fulfill({
      json: { ...createForms.task, configRevision: 1, fields: targetFields },
    }),
  )
  const event = {
    id: 'event-change',
    type: 'work_item.type_changed',
    occurredAt: '2026-12-26T09:00:00Z',
    actor: { id: member.memberId, name: member.name, kind: 'member' },
    data: { previousTypeId: 'story', typeId: 'task' },
  }
  await page.route(path + '/history*', (route) =>
    route.fulfill({ json: { items: changed() ? [event] : [] } }),
  )
  const commits: Api['RecordTypeChangeCommit'][] = []
  const previews: Api['RecordTypeChangeInput'][] = []
  const hash = () => previews.length.toString(16).padStart(64, '0')
  await page.route(path + ':preview-type-change', async (route) => {
    const input = post(route).postDataJSON() as Api['RecordTypeChangeInput']
    previews.push(input)
    expect(input).toMatchObject({
      targetTypeId: 'task',
      expectedRevision: state.record.revision,
    })
    const missing = input.values?.['reason'] !== reason
    const preview = {
      ...(missing
        ? { action: 'blocked' as const }
        : { action: 'change' as const, previewHash: hash() }),
      targetWorkflowId: flow.id,
      targetStatusId: status.id,
      availableWorkflows: [flow],
      availableStatuses: [status],
      fields: [
        input.fieldMappings?.[0] ?? {
          sourceFieldId: 'effort',
          targetFieldId: null,
        },
      ],
      missingFieldIds: missing ? ['reason'] : [],
      droppedLinks: [{ relationId: 'parts', count: 2 }],
      issues: missing
        ? [{ code: 'required_field', message: 'Raw server message' }]
        : [],
    } satisfies Api['RecordTypeChangePreview']
    await state.hold
    await route.fulfill({ json: preview })
  })
  await page.route(path + ':change-type', async (route) => {
    const input = post(route).postDataJSON() as Api['RecordTypeChangeCommit']
    expect(input).toEqual({ ...previews.at(-1), previewHash: hash() })
    expect(input).toMatchObject({
      fieldMappings: [mapping],
      values: { reason },
    })
    commits.push(input)
    if (commits.length === 1)
      return route.fulfill({
        status: 409,
        json: { code: 'stale_workflow_migration_preview', message: '' },
      })
    if (commits.length === 2) {
      changeBehind({})
      return route.fulfill({
        status: 409,
        json: { code: 'stale_revision', message: '' },
      })
    }
    changeBehind({
      typeId: 'task',
      values: { reason, estimate: 90 },
      status: status.id,
      workflow: { ...workflow, transitions: [] },
      flowTransitions: [],
    })
    return route.fulfill({ json: state.record })
  })

  await page.goto(recordPath, { waitUntil: 'commit' })
  const main = page.getByRole('main')
  const more = button(main, 'More')
  const dialog = await choose(page, more, 'Change type')
  const target = dialog.getByRole('combobox', { name: 'Target type' })
  await expect(target).toBeFocused()
  await target.click()
  await expect(page.getByRole('option')).toHaveText(['Task'])
  await page.getByRole('option', { name: 'Task' }).click()
  const send = button(dialog, 'Change type')
  await expect(dialog).toContainText(flow.name)
  await expect(dialog).toContainText(status.name)
  await expect(dialog).toContainText('Tasks (2 links)')
  await expect(dialog).toContainText('These values will be lost')
  await expect(dialog).not.toContainText('Raw server message')
  await expect(send).toBeDisabled()
  const keep = dialog.getByRole('combobox', { name: 'Keep Effort in' })
  await keep.click()
  await expect(page.getByRole('option')).toHaveText([
    'Do not keep',
    'Estimate points',
  ])
  await page.getByRole('option', { name: 'Estimate points' }).click()
  await expect.poll(() => previews.at(-1)?.fieldMappings).toEqual([mapping])
  const field = dialog.getByRole('textbox', { name: 'Reason' })
  await field.fill(reason)
  await expect(send).toBeEnabled()
  const release = holdChanges()
  const before = previews.length
  await send.click()
  await expect.poll(() => previews.length).toBeGreaterThan(before)
  await expect(send).toBeDisabled()
  release()
  await expect(dialog).toContainText('Something changed')
  await expect(field).toHaveValue(reason)
  await expect(send).toBeEnabled()
  expect(commits).toHaveLength(1)
  await send.click()
  await expect
    .poll(() => previews.at(-1)?.expectedRevision)
    .not.toBe(originalRevision)
  await expect(field).toHaveValue(reason)
  await expect(send).toBeEnabled()
  expect(commits).toHaveLength(2)
  await send.click()
  await expect(dialog).toHaveCount(0)
  expect(commits).toHaveLength(3)
  expect(commits[2]?.expectedRevision).toEqual(
    previews.at(-1)?.expectedRevision,
  )
  expect(commits[1]?.previewHash).not.toBe(commits[0]?.previewHash)
  await expect(more).toBeFocused()
  await expect(main).toContainText(reason)
  await expect(main).toContainText('Estimate points')
  await expect(main).toContainText(status.name)
  await main.getByRole('tab', { name: 'Activity' }).click()
  await expect(main.getByRole('tabpanel', { name: 'Activity' })).toContainText(
    /changed the item type/i,
  )
}

async function reads(page: Page) {
  await serveRecord(page)
  await page.goto(recordPath, { waitUntil: 'commit' })
  const more = button(page.getByRole('main'), 'More')
  await more.press('Enter', firstPage)
  await expect(page.getByRole('menuitem')).toHaveText(['Copy link'])
  await page.keyboard.press('Escape')
  await expect(more).toBeFocused()
}

export const itemCommandFlows = [
  [
    'a drawer copy keeps its title on refusal and reports dropped fields',
    'editor',
    copies,
  ],
  [
    'a type change keeps a mapping and a required value across a stale preview',
    'admin',
    changes,
  ],
  [
    'a viewer can share an item without copying it or changing its type',
    'viewer',
    reads,
  ],
] as const
