import { expect, it } from 'vitest'
import type { TypePreview } from '../../domains/work-items/src/change-type/api'
import {
  previewInput,
  previewOf,
  questions,
} from '../../domains/work-items/src/change-type/preview'
import { refusalText } from '../../domains/work-items/src/change-type/texts'
import type {
  RecordCreateForm,
  RecordField,
  RecordType,
} from '../../domains/work-items/src/record/api'
import {
  confirmation,
  fieldSummary,
  remap,
  targetsFor,
} from '../../domains/work-items/src/transfer/preview'
import { issueText } from '../../domains/work-items/src/transfer/texts'
import { textValue } from '../../domains/work-items/src/values'

const preview: TypePreview = {
  action: 'blocked',
  targetWorkflowId: 'review',
  targetStatusId: 'waiting',
  availableWorkflows: [{ id: 'review', name: 'Review' }],
  availableStatuses: [{ id: 'waiting', name: 'Waiting' }],
  fields: [
    { sourceFieldId: 'summary', targetFieldId: 'summary' },
    { sourceFieldId: 'note', targetFieldId: null },
  ],
  missingFieldIds: ['reason'],
  droppedLinks: [
    { relationId: 'parts', count: 1 },
    { relationId: 'waits', count: 2 },
    { relationId: 'parts', count: 3 },
  ],
  issues: [
    { code: 'required_field' },
    { code: 'internal' },
    { code: 'another' },
  ],
}
const field = (id: string): RecordField => ({
  id,
  name: id,
  kind: 'text',
  readOnly: false,
})
const type: RecordType = { id: 'task', name: 'Task', isTask: true, fields: [] }
const form: RecordCreateForm = {
  configRevision: 1,
  canAssignRoles: false,
  requiredRoleIds: [],
  fields: [
    field('reason'),
    field('details'),
    field('summary'),
    field('remarks'),
  ],
}

it('reports the kept and lost values and totals the links per relation', () => {
  const result = previewOf(preview)
  const { kept, lost } = fieldSummary(preview.fields)
  expect(kept).toEqual([{ sourceFieldId: 'summary', targetFieldId: 'summary' }])
  expect(lost).toEqual([{ sourceFieldId: 'note', targetFieldId: null }])
  expect([...result.links]).toEqual([
    ['parts', 4],
    ['waits', 2],
  ])
  expect(result.reasons).toEqual(['changeTypeMissing', 'changeTypeBlocked'])
})

it('offers only free writable fields of the same kind and keeps the current mapping selectable', () => {
  const targets: RecordField[] = [
    ...form.fields,
    { ...field('owner'), kind: 'member' },
    { ...field('locked'), readOnly: true },
  ]
  const mappings = remap([], 'other', 'remarks')
  const input = {
    values: { reason: 'a' },
    fieldMappings: remap(mappings, 'note', 'details'),
  }
  expect(targetsFor(field('note'), targets, preview, input)).toEqual([
    field('details'),
  ])
  expect(targetsFor(field('other'), targets, preview, input)).toEqual([
    field('remarks'),
  ])
  expect(remap(input.fieldMappings, 'note', '')).toEqual(mappings)
})

it('keeps asking about edited values after a successful preview, without asking for unrelated fields', () => {
  const current = new Map([['field/reason', textValue('because')]])
  expect(
    questions(
      form,
      type,
      { ...preview, missingFieldIds: [] },
      new Map(),
      'field/reason',
    ).map((field) => field.name),
  ).toEqual(['reason'])
  expect(
    questions(form, type, preview, new Map()).map(({ name }) => name),
  ).toEqual(['reason'])
  expect(
    questions(form, type, { ...preview, missingFieldIds: [] }, current).map(
      ({ name }) => name,
    ),
  ).toEqual(['reason'])
})

it('keeps an answer made visible by mapping and closes it when its deciding field changes', () => {
  const conditional = {
    ...form,
    fields: [
      {
        ...field('reason'),
        visibleWhen: { fieldId: 'urgent', equals: true },
      },
    ],
    conditionValues: { urgent: false },
  }
  const ready = { ...preview, missingFieldIds: [] }
  const current = new Map([['field/reason', textValue('because')]])
  expect(
    questions(conditional, type, ready, current).map(({ name }) => name),
  ).toEqual(['reason'])
  current.set('field/urgent', { kind: 'flag', on: false })
  expect(questions(conditional, type, ready, current)).toEqual([])
})

it('commits the exact preview input and never substitutes server defaults or a new revision', () => {
  const first = previewInput(type, 'r1', {}, form, new Map())
  expect(first).toEqual({ targetTypeId: 'task', expectedRevision: 'r1' })
  const choices = {
    fieldMappings: remap([], 'note', 'details'),
    targetWorkflowId: 'review',
    targetStatusId: 'waiting',
  }
  const changed = previewInput(
    type,
    'r2',
    choices,
    form,
    new Map([['field/reason', textValue('ready')]]),
  )
  if (!first || !changed) throw new Error('NO_INPUT')
  expect(confirmation(first, preview, false)).toBeUndefined()
  const ready = {
    ...preview,
    action: 'change' as const,
    previewHash: 'a'.repeat(64),
    missingFieldIds: [],
    issues: [],
  }
  expect(confirmation(first, ready, true)).toEqual({
    ...first,
    previewHash: ready.previewHash,
  })
  expect(confirmation(changed, ready, true)).toEqual({
    ...choices,
    targetTypeId: 'task',
    expectedRevision: 'r2',
    values: { reason: 'ready' },
    previewHash: ready.previewHash,
  })
})

it('uses localized issue keys for blocked previews and commit refusals', () => {
  expect(issueText('record_type_change_has_plan')).toBe('changeTypePlan')
  expect(issueText('record_type_change_bound_task')).toBe('changeTypeBound')
  expect(issueText('record_type_change_has_cross_space_links')).toBe(
    'changeTypeCross',
  )
  expect(issueText('record_type_change_blocked')).toBe('changeTypeBlocked')
  expect(issueText('type_change_requires_administrator')).toBe(
    'changeTypeAdmin',
  )
  expect(issueText('toString')).toBe('changeTypeBlocked')
  expect(refusalText({ issue: 'record_type_change_bound_task' })).toBe(
    'changeTypeBound',
  )
  expect(refusalText('stalePreview')).toBe('changeTypeUpdated')
})
