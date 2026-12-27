import { expect, it } from 'vitest'
import type {
  MoveInput,
  MovePreview,
} from '../../domains/work-items/src/move/api'
import {
  destinationsFor,
  commitMove,
  mapField,
  mapOption,
  moveSummary,
  optionChoices,
} from '../../domains/work-items/src/move/preview'
import { refusalText } from '../../domains/work-items/src/move/texts'
import { issueText } from '../../domains/work-items/src/transfer/texts'
import { sendKey } from '../../packages/platform/src/send-key'

const input: MoveInput = { targetProjectId: 'public', includeComments: true }
const option = {
  sourceFieldId: 'state',
  sourceOptionId: 'later',
  targetFieldId: 'stage',
}
const preview: MovePreview = {
  canMove: true,
  previewHash: 'a'.repeat(64),
  targetType: { id: 'card', key: 'task', name: 'Task' },
  mappedFields: [{ sourceFieldId: 'state', targetFieldId: 'stage' }],
  droppedFieldIds: ['note'],
  droppedOptions: [option],
  missingFieldIds: [],
  droppedMemberIds: [],
  staysBehind: {
    relationCount: 0,
    workTimeEntryCount: 0,
    hasPlan: false,
    fileCount: 0,
    omittedCommentCount: 0,
  },
  blockers: [],
}

it('binds a move to the reviewed revision and input, even with an implicit type', () => {
  const move = commitMove(input, 'r1', preview)
  expect(move).toEqual({
    ...input,
    revision: 'r1',
    previewHash: preview.previewHash,
  })
  expect(
    commitMove(input, 'r1', { ...preview, canMove: false }),
  ).toBeUndefined()
  expect(
    commitMove(input, 'r1', { ...preview, missingFieldIds: ['owner'] }),
  ).toBeUndefined()
  let next = 0
  const generate = () => String(++next)
  const first = sendKey(undefined, move, generate)
  const again = sendKey(
    first,
    commitMove({ ...input }, 'r1', preview),
    generate,
  )
  expect(again.key).toBe(first.key)
  for (const change of [
    { revision: 'r2' },
    { previewHash: 'b'.repeat(64) },
    { includeComments: false },
  ]) {
    expect(sendKey(first, { ...move, ...change }, generate).key).not.toBe(
      first.key,
    )
  }
})

it('keeps replacements editable after preview and removes only those for a remapped field', () => {
  const first = mapOption(input, option, 'pending')
  const other = { ...option, sourceFieldId: 'phase' }
  const both = mapOption(first, other, 'planned')
  expect(
    optionChoices(
      { ...preview, droppedOptions: [] },
      first.optionMapping ?? [],
    ),
  ).toMatchObject([{ option, value: 'pending' }])
  expect(mapOption(both, other, '')).toEqual(first)
  const mapped = mapField(both, 'state', 'status')
  expect(mapped).toEqual({
    ...input,
    fieldMapping: [{ sourceFieldId: 'state', targetFieldId: 'status' }],
    optionMapping: [
      {
        sourceFieldId: 'phase',
        sourceOptionId: 'later',
        targetOptionId: 'planned',
      },
    ],
  })
  expect(mapField(mapped, 'state', '')).toEqual(
    mapOption(input, other, 'planned'),
  )
})

it('includes lost fields exactly once and gives one reason for unknown blockers', () => {
  const lost = { sourceFieldId: 'note', targetFieldId: null }
  const fields = [...preview.mappedFields, lost]
  expect(moveSummary(preview).fields).toEqual(fields)
  expect(
    moveSummary({
      ...preview,
      mappedFields: fields,
      canMove: false,
      missingFieldIds: ['assignee'],
      blockers: [
        { code: 'record_move_active_sprint' },
        { code: 'future' },
        { code: 'unknown' },
      ],
    }),
  ).toEqual({ fields, reasons: ['moveSprint', 'moveBlocked', 'moveMissing'] })
  expect(refusalText('stalePreview')).toBe('moveUpdated')
  expect(refusalText({ issue: 'project_not_found' })).toBe('moveNotFound')
  expect(refusalText({ issue: 'record_was_moved' })).toBe('moveAlready')
  expect(refusalText({ issue: 'future' })).toBe('moveBlocked')
  expect(issueText('record_type_change_open_review_issues')).toBe(
    'changeTypeReviewIssues',
  )
  expect(issueText('record_type_change_work_time_incompatible')).toBe(
    'changeTypeTime',
  )
})

it('groups open projects by space, including a project without a visible space', () => {
  const project = (id: string, spaceId: string) => ({ id, spaceId, name: id })
  const projects = [
    project('a', 'one'),
    project('source', 'one'),
    project('b', 'other'),
    project('c', 'one'),
  ]
  expect(
    destinationsFor(
      { state: 'ready', value: projects },
      { state: 'ready', value: [{ id: 'one', name: 'Studio' }] },
      'source',
    ),
  ).toEqual({
    state: 'ready',
    value: [
      { ...projects[0], space: 'Studio' },
      { ...projects[3], space: 'Studio' },
      { ...projects[2], space: undefined },
    ],
  })
})
