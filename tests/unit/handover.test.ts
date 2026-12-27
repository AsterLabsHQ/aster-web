import { HttpError } from '@aster/transport'
import { expect, it } from 'vitest'
import { handoverRefusal } from '../../apps/web/src/server/handover'
import type {
  Batch,
  Preview,
} from '../../domains/spaces/src/members/handover/api'
import {
  confirm,
  fieldsError,
  kinds,
  remaining,
  running,
  selection,
  successors,
  type Draft,
} from '../../domains/spaces/src/members/handover/selection'
import { reason } from '../../domains/spaces/src/members/handover/texts'

const draft: Draft = {
  successor: { kind: 'person', id: 'maya', label: 'Maya' },
  kinds,
  types: [],
}
const all = {
  memberId: 'liam',
  successorId: 'maya',
  kinds: ['assignee', 'roles', 'nodeOwners'],
} as const
const preview: Preview = {
  eligibleItems: 1,
  assigneeItems: 1,
  roleItems: 1,
  nodeOwnerItems: 1,
  soleActiveNodeItems: 1,
  hiddenItems: 7,
  blockedItems: 1,
  rejections: [{ id: 'blocked', code: 'record_archived' }],
  previewHash: 'a'.repeat(64),
}
it('offers active human project members including viewers and never the source', () => {
  const human = {
    id: 'liam',
    name: 'Liam',
    kind: 'human',
    role: 'admin',
    disabled: false,
  } as const
  const viewer = { ...human, id: 'mei', name: 'Mei', role: 'viewer' } as const
  const editor = { ...human, id: 'maya', name: 'Maya', role: 'editor' } as const
  expect(
    successors(
      [
        human,
        viewer,
        editor,
        { ...human, id: 'bot', kind: 'agent' },
        { ...human, id: 'disabled', disabled: true },
      ],
      'liam',
    ),
  ).toStrictEqual([viewer, editor])
})

it('retains unavailable choices until the administrator reviews them', () => {
  const people = [{ id: 'maya', name: 'Maya' }]
  const types = [{ id: 'bug', name: 'Bug' }]
  const chosen: Draft = {
    ...draft,
    types: [{ kind: 'option', id: 'bug', label: 'Bug' }],
  }
  expect(fieldsError(chosen, people, [])).toBe('handoverMissingType')
  expect(fieldsError(chosen, [], types)).toBe('handoverNobody')
  expect(fieldsError(chosen, [{ id: 'mei', name: 'Mei' }], types)).toBe(
    'handoverMembers',
  )
  expect(fieldsError(chosen, people, types)).toBeUndefined()
  expect(selection('liam', chosen)).toStrictEqual({ ...all, typeIds: ['bug'] })
})

it('includes every type by omission and sends only the selected assignment kinds and type ids', () => {
  expect(selection('liam', draft)).toStrictEqual(all)
  expect(
    selection('liam', {
      ...draft,
      kinds: ['nodeOwners', 'assignee'],
      types: [
        { kind: 'option', id: 'bug', label: 'Bug' },
        { kind: 'option', id: 'story', label: 'Story' },
      ],
    }),
  ).toStrictEqual({
    ...all,
    kinds: ['assignee', 'nodeOwners'],
    typeIds: ['bug', 'story'],
  })
  expect(selection('liam', draft)).toStrictEqual(all)
})

it('does not broaden an empty assignment selection or silently drop excess types', () => {
  expect(selection('maya', draft)).toBeUndefined()
  expect(selection('liam', { ...draft, successor: null })).toBeUndefined()
  expect(selection('liam', { ...draft, kinds: [] })).toBeUndefined()
  const types = Array.from({ length: 101 }, (_, i) => ({
    kind: 'option' as const,
    id: String(i),
    label: 'Type ' + String(i),
  }))
  expect(selection('liam', { ...draft, types })).toBeUndefined()
  expect(
    selection('liam', { ...draft, types: types.slice(0, 100) })?.typeIds,
  ).toHaveLength(100)
})

it('binds start to just the reviewed selection and its hash, never to blocker ids or counts', () => {
  const input = selection('liam', draft)
  if (!input) throw new Error('Missing selection')
  expect(confirm(input, preview)).toStrictEqual({
    ...all,
    previewHash: preview.previewHash,
  })
  const changed = { ...preview, previewHash: 'b'.repeat(64) }
  expect(confirm(input, changed)).toStrictEqual({
    ...all,
    previewHash: changed.previewHash,
  })
  expect(confirm(input, { ...changed, eligibleItems: 0 })).toBeUndefined()
  expect(input).toStrictEqual(all)
})

it('distinguishes a stale preview from ongoing batches and permission or membership changes', () => {
  for (const code of ['invalid_handover_preview', 'handover_empty']) {
    expect(handoverRefusal(new HttpError(409, code, 'repreview'))).toBe(
      'changed',
    )
    expect(handoverRefusal(new HttpError(403, code, null))).toBe('forbidden')
  }
  expect(handoverRefusal(new HttpError(409, 'record_batch_busy', null))).toBe(
    'busy',
  )
  expect(
    handoverRefusal(new HttpError(400, 'handover_member_unavailable', null)),
  ).toBe('members')
  expect(
    handoverRefusal(new HttpError(404, 'record_batch_not_found', null)),
  ).toBe('gone')
  expect(handoverRefusal(new TypeError())).toBe('connection')
  expect(handoverRefusal(new HttpError(409, 'other', null))).toBe('failed')
})

it('keeps completed changes distinct from untried, rejected and over-limit work', () => {
  const batch: Batch = {
    id: 'one',
    status: 'failed',
    totalItems: 5000,
    changedItems: 45,
    rejectedItems: 5,
  }
  expect(remaining(batch, 5600)).toStrictEqual({ untried: 4950, outside: 600 })
  expect(
    remaining({ ...batch, status: 'completed', totalItems: 50 }, 50),
  ).toStrictEqual({ untried: 0, outside: 0 })
  expect(running(batch)).toBe(false)
  expect(running({ ...batch, status: 'canceled' })).toBe(false)
  expect(running({ ...batch, status: 'queued' })).toBe(true)
  expect(running({ ...batch, status: 'running' })).toBe(true)
})

it('explains linked roles, unfinished nodes and item states without server messages', () => {
  expect(reason('handover_role_forbidden')).toBe('handoverRoleForbidden')
  expect(reason('handover_node_required')).toBe('handoverNodeRequired')
  expect(reason('handover_role_required')).toBe('handoverRoleRequired')
  expect(reason('node_assignees_edit_forbidden')).toBe('handoverLinked')
  expect(reason('invalid_node_assignee')).toBe('handoverInvalidOwner')
  expect(reason('record_archived')).toBe('handoverArchived')
  expect(reason('record_frozen')).toBe('handoverFrozen')
  expect(reason('record_terminated')).toBe('handoverEnded')
  expect(reason('stale_revision')).toBe('handoverItemChanged')
  expect(reason('other')).toBe('handoverUnknown')
})
