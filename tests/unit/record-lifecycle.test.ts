import { HttpError } from '@aster/transport'
import { expect, it, vi } from 'vitest'
import { lifecycleRefusal } from '../../apps/web/src/server/records'
import type {
  LifecycleApi,
  RecordDetail,
  RecordSnapshot,
} from '../../domains/work-items/src/record/api'
import { itemAccess } from '../../domains/work-items/src/record/access'
import { describeRecord } from '../../domains/work-items/src/record/definition'
import { stepsOf } from '../../domains/work-items/src/record/history'
import {
  type StateCommand,
  actionsFor,
  availableReasons,
  lifecycle,
  lifecycleMessage,
} from '../../domains/work-items/src/record/lifecycle'
import { loadTexts } from '../../packages/i18n/src/index'
import { record } from '../browser/records'

const at = '2026-12-25T12:00:00Z'
const task = { id: 'task', name: 'Task', isTask: true, fields: [] }
const names = { owner: 'Assignee', schedule: 'Schedule', estimate: 'Estimate' }
const detail: RecordDetail = {
  record: {
    id: record.id,
    typeId: task.id,
    title: record.title,
    status: record.status,
    revision: record.revision,
    workflow: record.workflow,
    roleDefinitions: [{ id: 'lead', name: 'Lead' }],
    assigneeIds: [],
    values: { notes: 'Current text', goal: 'Launch' },
  },
  fields: [
    { id: 'goal', kind: 'text', name: 'Goal', readOnly: false },
    { id: 'notes', kind: 'rich_text', name: 'Notes', readOnly: false },
  ],
  canAssignRoles: true,
  members: [],
  followed: false,
  followerCount: 0,
  lifecycleActions: [],
}

it('takes only granted menu actions in product order and prompts before writes that need input', () => {
  expect(actionsFor([], false)).toEqual([lifecycle.copy])
  expect(actionsFor(['archive'], false)).toEqual([
    lifecycle.copy,
    lifecycle.move,
    lifecycle.archive,
  ])
  expect(actionsFor(['resume'], false, true)).toEqual([lifecycle.copy])
  expect(actionsFor(['changeType'], false)).toEqual([
    lifecycle.copy,
    lifecycle.changeType,
  ])
  expect(actionsFor([], true)).toEqual([lifecycle.copy, lifecycle.duplicate])
  const actions = actionsFor(
    ['delete', 'archive', 'changeType', 'terminate', 'freeze'],
    true,
  )
  expect(actions.map(({ kind, ask, tone }) => [kind, ask, tone])).toEqual([
    ['copy', 'nothing', 'default'],
    ['duplicate', 'dialog', 'default'],
    ['changeType', 'dialog', 'default'],
    ['move', 'dialog', 'default'],
    ['freeze', 'note', 'default'],
    ['terminate', 'reason', 'default'],
    ['archive', 'nothing', 'default'],
    ['delete', 'confirmation', 'destructive'],
  ])
  expect(actionsFor(['unarchive', 'unfreeze', 'resume'], true)).toEqual([
    lifecycle.copy,
    lifecycle.duplicate,
    lifecycle.unfreeze,
    lifecycle.resume,
    lifecycle.unarchive,
  ])
  const endings: StateCommand[] = [
    lifecycle.unfreeze,
    lifecycle.resume,
    lifecycle.unarchive,
  ]
  expect(endings.map(({ ends, ask }) => [ends, ask])).toEqual([
    ['freeze', 'nothing'],
    ['termination', 'nothing'],
    [undefined, 'nothing'],
  ])
})

it('dispatches each kind with just the inputs of that operation', async () => {
  const api = {
    follow: vi.fn<LifecycleApi['follow']>().mockResolvedValue(undefined),
    copyLink: vi.fn<LifecycleApi['copyLink']>().mockResolvedValue(true),
    freeze: vi.fn<LifecycleApi['freeze']>().mockResolvedValue(detail.record),
    terminate: vi
      .fn<LifecycleApi['terminate']>()
      .mockResolvedValue(detail.record),
    archive: vi.fn<LifecycleApi['archive']>().mockResolvedValue(detail.record),
    unfreeze: vi
      .fn<LifecycleApi['unfreeze']>()
      .mockResolvedValue(detail.record),
    resume: vi.fn<LifecycleApi['resume']>().mockResolvedValue(detail.record),
    unarchive: vi
      .fn<LifecycleApi['unarchive']>()
      .mockResolvedValue(detail.record),
    delete: vi.fn<LifecycleApi['delete']>().mockResolvedValue(undefined),
    recover: vi
      .fn<LifecycleApi['recover']>()
      .mockResolvedValue({ revision: 'live' }),
    followers: vi.fn<LifecycleApi['followers']>(),
    reasons: vi.fn<LifecycleApi['reasons']>(),
    tombstone: vi.fn<LifecycleApi['tombstone']>(),
  } satisfies LifecycleApi
  const place = { projectId: 'apollo', recordId: record.id }
  const href = '/s/design/p/apollo/r/' + record.id
  const revision = record.revision
  const input = {
    api,
    place,
    revision,
    note: 'Awaiting feedback',
    reasonId: 'duplicate',
  }
  await lifecycle.follow.call(input)
  await lifecycle.unfollow.call(input)
  expect(api.follow.mock.calls).toStrictEqual([
    [place, true],
    [place, false],
  ])
  await expect(lifecycle.copy.call({ api, href })).resolves.toBe(true)
  expect(api.copyLink.mock.calls).toStrictEqual([[href]])
  await lifecycle.freeze.call(input)
  await lifecycle.freeze.call({ api, place, revision })
  expect(api.freeze.mock.calls).toStrictEqual([
    [place, { revision, note: input.note }],
    [place, { revision }],
  ])
  await lifecycle.terminate.call(input)
  await lifecycle.terminate.call({ api, place, revision })
  expect(api.terminate.mock.calls).toStrictEqual([
    [place, { revision, reasonId: input.reasonId, note: input.note }],
    [place, { revision }],
  ])
  for (const kind of ['archive', 'unarchive', 'resume', 'unfreeze'] as const) {
    await lifecycle[kind].call(input)
    expect(api[kind].mock.calls).toStrictEqual([[place, { revision }]])
  }
  await lifecycle.delete.call(input)
  await lifecycle.recover.call({ ...input, revision: 'tombstone' })
  expect(api.delete.mock.calls).toStrictEqual([[place, revision]])
  expect(api.recover.mock.calls).toStrictEqual([[place, 'tombstone']])
})

it('offers only enabled reasons in their configured order and leaves past choices intact', () => {
  const reasons = [
    { id: 'b', name: 'Duplicate' },
    { id: 'old', name: 'Withdrawn', disabled: true },
    { id: 'a', name: 'No longer needed', disabled: false },
  ]
  expect(availableReasons(reasons).map(({ id }) => id)).toEqual(['b', 'a'])
  expect(availableReasons(reasons.slice(1, 2))).toEqual([])
  expect(availableReasons([])).toEqual([])
  expect(reasons[1]).toEqual({ id: 'old', name: 'Withdrawn', disabled: true })
})

it('locks title, status, task fields, roles, plain and formatted text independently of comments', () => {
  function check(
    state: Partial<RecordSnapshot>,
    viewer: boolean,
    edit: boolean,
    comments: boolean,
  ) {
    const current = { ...detail.record, ...state }
    expect(itemAccess(current, viewer)).toEqual({ edit, comments })
    const shown = describeRecord(
      { ...detail, record: current },
      task,
      names,
      viewer,
    )
    expect(shown.readOnly).toEqual({ title: !edit, status: !edit })
    expect(shown.fields.map(({ name, readOnly }) => [name, readOnly])).toEqual(
      ['Assignee', 'Schedule', 'Estimate', 'Lead', 'Goal', 'Notes'].map(
        (name) => [name, !edit],
      ),
    )
  }
  check({}, false, true, true)
  check({}, true, false, false)
  check({ freeze: { at } }, false, false, true)
  check({ termination: { at } }, false, false, true)
  check({ freeze: { at }, termination: { at } }, false, false, true)
  check({ freeze: { at } }, true, false, false)
  check({ archivedAt: at }, false, false, false)
  check({ termination: { at }, freeze: { at } }, true, false, false)
})

async function words(locale: 'en' | 'zh-CN') {
  const texts = await loadTexts(locale, () => Error('offline'))
  await texts.later.get('items')?.()?.arriving
  return texts.instance.t
}

it('explains refusals by code, including dependency failures with details withheld', async () => {
  const en = await words('en')
  const zh = await words('zh-CN')
  const cases = [
    [409, 'stale_revision', 'recordStale', /changed/i],
    [409, 'record_has_active_children', 'lifecycleChildren', /child/i],
    [409, 'record_has_active_successor', 'lifecycleSuccessor', /successor/i],
    [
      409,
      'record_already_completed',
      'lifecycleCompleted',
      /finished|completed/i,
    ],
    [
      409,
      'record_termination_blocked',
      'lifecycleTerminationBlocked',
      /administrator.+open child/i,
    ],
    [409, 'record_archive_blocked', 'lifecycleArchiveBlocked', /archiv/i],
    [
      409,
      'record_unarchive_blocked',
      'lifecycleUnarchiveBlocked',
      /archiv|restor/i,
    ],
    [
      409,
      'record_delete_blocked',
      'lifecycleDeleteBlocked',
      /delet|recycle bin/i,
    ],
    [409, 'record_restore_blocked', 'lifecycleRestoreBlocked', /restor/i],
    [409, 'record_frozen', 'lifecycleFrozen', /unfreeze/i],
    [409, 'record_terminated', 'lifecycleTerminated', /resume/i],
    [409, 'record_archived', 'linksArchived', /restore/i],
    [
      403,
      'record_action_forbidden',
      'lifecycleForbidden',
      /permission|administrator/i,
    ],
    [
      403,
      'project_admin_required',
      'lifecycleForbidden',
      /permission|administrator/i,
    ],
    [404, 'record_not_found', 'lifecycleGone', /access|available|find/i],
    [400, 'invalid_input', 'lifecycleInvalid', /note.+reason/i],
  ] as const
  for (const [status, code, key, wording] of cases) {
    const result = lifecycleRefusal(new HttpError(status, code, null))
    expect(lifecycleMessage(result), code).toBe(key)
    expect(en(key), code).toMatch(wording)
    expect(zh(key), code).toMatch(/[\u4e00-\u9fff]/u)
  }
  const offline = lifecycleMessage(lifecycleRefusal(new Error('offline')))
  expect(en(offline)).toMatch(/try again/i)
  expect(zh(offline)).toContain('重试')
})

it('names each whole-item event in both history languages', async () => {
  const en = await words('en')
  const zh = await words('zh-CN')
  for (const [type, key, verb] of [
    ['type_changed', 'historyTypeChanged', /changed the item type/i],
    ['archived', 'historyArchived', /archived/],
    ['restored', 'historyRestored', /restored|unarchived/],
    ['deleted', 'historyDeleted', /moved/],
    ['recovered', 'historyRecovered', /recovered|restored|out of/],
    ['terminated', 'historyTerminated', /terminated/],
    ['resumed', 'historyResumed', /resumed/],
    ['frozen', 'historyFrozen', /froze/],
    ['unfrozen', 'historyUnfrozen', /unfroze/],
  ] as const) {
    const event = {
      type: 'work_item.' + type,
      id: type,
      occurredAt: at,
      actor: { id: 'liam', name: 'Liam Chen' },
      data: {},
    }
    expect(stepsOf(event, detail, task)).toMatchObject([{ text: key }])
    expect(en(key), type).toMatch(verb)
    expect(zh(key), type).toMatch(/[\u4e00-\u9fff]/u)
  }
})
