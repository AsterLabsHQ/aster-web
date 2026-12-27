import { expect, type Page, type Route } from '@playwright/test'
import type { components } from '../../packages/transport/src/contract'
import { createForms } from './creates'
import {
  members,
  record,
  recordForm,
  recordId,
  recordPath,
  serveRecord,
} from './records'
import { member } from './session'

type Api = components['schemas']
const path = '/open/v1/projects/apollo/records/' + recordId
const targetProjectId = 'trailer.v2'
const project = '/open/v1/projects/' + targetProjectId
const type = { id: 'story', key: 'story', name: 'Story' }
const fields = [
  {
    id: 'estimate',
    key: 'estimate',
    kind: 'number',
    name: 'Estimate points',
    required: true,
    readOnly: false,
  },
  {
    id: 'platform',
    key: 'area',
    kind: 'select',
    name: 'Platform',
    readOnly: false,
    options: [{ id: 'browser', label: 'Browser', color: 'purple' }],
  },
]
const mapping = { sourceFieldId: 'effort', targetFieldId: 'estimate' }
const option = {
  sourceFieldId: 'area',
  sourceOptionId: 'web',
  targetOptionId: 'browser',
}
const moved = {
  ...record,
  id: '01981f3e-7b52-7d3a-9c41-3f2b6a1d5e91',
  displayCode: 'STORY-9',
  values: { estimate: 90, platform: 'browser' },
  movedFrom: { projectId: 'apollo', recordId, title: record.title },
}
const newPage = '/s/studio/p/trailer.v2/r/' + moved.id
const command = 'Move to another project'
const firstPage = { timeout: 20_000 }
const main = (page: Page) => page.getByRole('main')
const more = (page: Page) =>
  main(page).getByRole('button', { name: 'More', exact: true })

async function destination(page: Page) {
  const newPath = project + '/records/' + moved.id
  await page.route(project + '/members', (route) =>
    route.fulfill({
      json: { items: members.filter(({ id }) => id === member.memberId) },
    }),
  )
  await page.route(newPath, (route) => route.fulfill({ json: moved }))
  await page.route(newPath + '/detail-form', (route) =>
    route.fulfill({ json: { ...recordForm, fields } }),
  )
  for (const suffix of ['/comments*', '/history*'])
    await page.route(newPath + suffix, (route) =>
      route.fulfill({ json: { items: [] } }),
    )
}

function post(route: Route) {
  const request = route.request()
  expect(request.method()).toBe('POST')
  expect(request.headers()['x-csrf-token']).toBe(member.csrfToken)
  return request
}

async function open(page: Page, blocked: boolean) {
  const { state, holdChanges, changeBehind } = await serveRecord(page)
  changeBehind({ values: { effort: 90, area: 'web', reviewers: ['liam'] } })
  await page.route(path + '/detail-form', (route) =>
    route.fulfill({
      json: {
        ...recordForm,
        recordRevision: state.record.revision,
        lifecycleActions: ['archive'],
        fields: recordForm.fields.filter(({ id }) =>
          ['area', 'effort', 'reviewers'].includes(id),
        ),
      },
    }),
  )
  await page.route(project + '/record-schema', (route) =>
    route.fulfill({
      json: {
        configRevision: 1,
        types: [
          {
            ...type,
            visibility: 'project',
            isTask: false,
            fields: [],
            workflows: [],
          },
        ],
        relations: [],
      },
    }),
  )
  await page.route(project + '/record-types/story/create-form', (route) =>
    route.fulfill({
      json: { ...createForms.task, typeId: type.id, fields, configRevision: 1 },
    }),
  )
  const previews: Api['RecordMoveInput'][] = []
  const keys: (string | undefined)[] = []
  const hash = () => previews.length.toString(16).padStart(64, '0')
  await page.route(path + ':preview-move', async (route) => {
    const input = post(route).postDataJSON() as Api['RecordMoveInput']
    previews.push(input)
    expect(input.targetProjectId).toBe(targetProjectId)
    const field = blocked ? mapping : input.fieldMapping?.[0]
    const canMove = !blocked && !!field
    const preview = {
      canMove,
      // A hash alone must never enable a blocked move.
      ...((canMove || blocked) && { previewHash: hash() }),
      targetType: type,
      mappedFields: [
        field ?? { sourceFieldId: 'effort', targetFieldId: null },
        { sourceFieldId: 'area', targetFieldId: 'platform' },
      ],
      droppedFieldIds: field ? [] : ['effort'],
      droppedOptions:
        input.optionMapping !== undefined && input.optionMapping.length > 0
          ? []
          : [
              {
                sourceFieldId: 'area',
                targetFieldId: 'platform',
                sourceOptionId: 'web',
                label: 'Web',
              },
            ],
      missingFieldIds: field ? [] : ['estimate'],
      droppedMemberIds: ['liam'],
      staysBehind: {
        relationCount: 2,
        workTimeEntryCount: 3,
        hasPlan: true,
        fileCount: 4,
        omittedCommentCount: input.includeComments ? 5 : 0,
      },
      blockers: blocked
        ? [{ code: 'record_move_active_sprint', message: 'Raw server message' }]
        : [],
    } satisfies Api['RecordMovePreview']
    await state.hold
    await route.fulfill({ json: preview })
  })
  await page.route(path + ':move', async (route) => {
    const request = post(route)
    keys.push(request.headers()['idempotency-key'])
    expect(request.postDataJSON()).toEqual({
      ...previews.at(-1),
      revision: state.record.revision,
      previewHash: hash(),
    })
    if (keys.length === 1)
      return route.fulfill({
        status: 409,
        json: { code: 'stale_record_move_preview', message: '' },
      })
    if (keys.length === 2) return route.abort('failed')
    return route.fulfill({ status: 201, json: moved })
  })
  await page.goto(recordPath, { waitUntil: 'commit' })
  await more(page).press('Enter', firstPage)
  await page.getByRole('menuitem', { name: command }).press('Enter')
  const dialog = page.getByRole('dialog', { name: command })
  const picker = dialog.getByRole('combobox', { name: 'Target project' })
  await expect(picker).toBeFocused()
  await picker.click()
  await expect(
    page.getByRole('option', { name: /Design.*Voyager/ }),
  ).toBeVisible()
  await expect(page.getByRole('option', { name: /Apollo/ })).toHaveCount(0)
  await page.getByRole('combobox', { name: 'Filter options' }).fill('trail')
  await expect(page.getByRole('option')).toHaveCount(1)
  await page.getByRole('option', { name: /Studio.*Trailer/ }).click()
  const send = dialog.getByRole('button', { name: 'Move', exact: true })
  return { dialog, send, keys, previews, holdChanges }
}

async function moves(page: Page) {
  await destination(page)
  const { dialog, send, keys, previews, holdChanges } = await open(page, false)
  await expect(dialog).toContainText('These values will be lost')
  await expect(dialog).toContainText('cannot be resumed')
  await expect(dialog).toContainText('Only mapped values')
  await expect(dialog).toContainText('Estimate points')
  await expect(dialog).toContainText('Liam Chen')
  await expect(dialog).toContainText('5 comments over the limit')
  await expect(
    dialog.getByRole('switch', { name: 'Take comments along' }),
  ).toBeChecked()
  await expect(send).toBeDisabled()
  expect(previews[0]).toEqual({ targetProjectId, includeComments: true })
  await dialog.getByRole('combobox', { name: 'Keep Effort in' }).click()
  await page.getByRole('option', { name: 'Estimate points' }).click()
  await expect(send).toBeEnabled()
  await dialog.getByRole('combobox', { name: 'Replace Web in' }).click()
  await page.getByRole('option', { name: 'Browser' }).click()
  await expect
    .poll(() => previews.at(-1))
    .toMatchObject({
      fieldMapping: [mapping],
      optionMapping: [option],
    })
  await expect(send).toBeEnabled()
  const reviewed = previews.at(-1)
  const before = previews.length
  const release = holdChanges()
  await send.click()
  await expect.poll(() => previews.length).toBeGreaterThan(before)
  await expect(send).toBeDisabled()
  release()
  await expect(dialog).toContainText('Something changed')
  await expect(send).toBeEnabled()
  expect(previews.at(-1)).toEqual(reviewed)
  expect(keys).toHaveLength(1)
  await send.click()
  await expect(dialog.getByRole('alert')).toHaveText(/connection|try again/i)
  await send.click()
  await expect(page).toHaveURL(newPage)
  await expect(page.locator('[data-toast]')).toContainText('Moved to Trailer')
  await expect(main(page).getByRole('heading', { level: 2 })).toHaveText(
    moved.title,
  )
  await expect(
    main(page).getByRole('link', { name: 'Moved from ' + record.title }),
  ).toHaveAttribute('href', recordPath)
  expect(keys[0]).toBeTruthy()
  expect(keys[1]).toBeTruthy()
  expect(keys[1]).not.toEqual(keys[0])
  expect(keys[2]).toEqual(keys[1])
}

async function refuses(page: Page) {
  const { dialog, send, keys } = await open(page, true)
  await expect(dialog).toContainText('This item is in an active sprint.')
  await expect(dialog).not.toContainText('Raw server message')
  await expect(send).toBeDisabled()
  await page.keyboard.press('Escape')
  await expect(more(page)).toBeFocused()
  expect(keys).toHaveLength(0)
}

async function original(page: Page) {
  await destination(page)
  const { changeBehind, state } = await serveRecord(page)
  changeBehind({
    termination: { at: '2026-12-25T12:00:00Z', memberId: member.memberId },
    movedTo: {
      projectId: targetProjectId,
      recordId: moved.id,
      title: moved.title,
    },
  })
  await page.route(path + '/detail-form', (route) =>
    route.fulfill({
      json: {
        ...recordForm,
        recordRevision: state.record.revision,
        lifecycleActions: ['resume'],
      },
    }),
  )
  await page.goto(recordPath, { waitUntil: 'commit' })
  const bar = main(page)
    .getByRole('region')
    .filter({ hasText: 'Moved to ' + moved.title })
  await expect(bar).toBeVisible(firstPage)
  await expect(main(page).getByRole('button', { name: 'Resume' })).toHaveCount(
    0,
  )
  await bar.getByRole('link', { name: 'Open' }).press('Enter')
  await expect(page).toHaveURL(newPage)
  await expect(
    main(page).getByRole('link', { name: 'Moved from ' + record.title }),
  ).toBeVisible()
}

export const itemMoveFlows = [
  [
    'a move keeps both mappings across a stale preview and opens the new item',
    'admin',
    moves,
  ],
  [
    'a blocked move explains why and leaves the original open',
    'admin',
    refuses,
  ],
  [
    'a moved original opens the new item instead of offering Resume',
    'admin',
    original,
  ],
] as const
