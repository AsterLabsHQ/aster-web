import { expect, it } from 'vitest'
import type {
  Definition,
  Field,
  Form,
  ItemType,
  Workflow,
} from '../../domains/project-settings/src/api'
import {
  limitFields,
  putAccess,
  valuesOf as accessOf,
} from '../../domains/project-settings/src/access/form'
import { editOf } from '../../domains/project-settings/src/edit-of'
import { putField } from '../../domains/project-settings/src/fields/edit'
import {
  fieldOf,
  valuesOf as fieldValues,
} from '../../domains/project-settings/src/fields/form'
import {
  askedOf,
  askedProblem,
  fieldOf as askedField,
  firstAsked,
} from '../../domains/project-settings/src/forms/asked'
import {
  dropStepForm,
  putStepValues,
  stepFormsOf,
  valuesOf as stepValues,
} from '../../domains/project-settings/src/step-forms/form'
import { stepsOf } from '../../domains/project-settings/src/step-forms/steps'
import { putWorkflow } from '../../domains/project-settings/src/workflows/edit'
import {
  problemsOf,
  valuesOf as workflowValues,
  withStatuses,
  workflowOf,
} from '../../domains/project-settings/src/workflows/form'

// One person has a dialog open while another changes the same part. Each test does it in
// that order: open, change by somebody else, save.
const reason: Field = {
  id: 'reason',
  key: 'reason',
  name: 'Reason',
  kind: 'text',
}
const urgent: Field = { ...reason, id: 'urgent', kind: 'boolean' }
const main: Workflow = {
  id: 'main',
  key: 'main',
  name: 'Main',
  initialStatusId: 'open',
  statuses: [
    { id: 'open', name: 'Open', category: 'todo' },
    { id: 'closed', name: 'Closed', category: 'done' },
  ],
  transitions: [
    { from: 'open', to: 'closed' },
    { from: 'closed', to: 'open' },
  ],
}
const story: ItemType = {
  id: 'story',
  key: 'story',
  name: 'Story',
  fieldBindings: [{ fieldId: 'reason' }, { fieldId: 'urgent' }],
  roleIds: [],
  workflowIds: ['main'],
  defaultWorkflowId: 'main',
}
const definition: Definition = {
  relations: [],
  fields: [reason, urgent],
  forms: [],
  roles: [],
  workflows: [main],
  types: [story],
}
const newId = () => 'new'
const [close] = stepsOf(main).map(({ id }) => id)
const entered = {
  name: 'Why',
  typeId: 'story',
  asked: [{ id: 'reason', need: 'always' }],
  stepIds: [close ?? ''],
} as const
function never(): never {
  throw Error('missing')
}
const withForm = putStepValues(definition, undefined, entered, newId) ?? never()

it('puts what a person changed into the newest part', () => {
  const values = { ...fieldValues(definition, reason, newId), name: 'Cause' }
  const rename = editOf(
    reason,
    (now: Definition) => now.fields,
    (now, before) =>
      putField(now, fieldOf(values, before, newId), values.typeIds),
  )
  const now: Definition = {
    ...definition,
    fields: [{ ...reason, unit: 'days' } as Field, urgent],
  }
  expect(rename(now)?.fields).toEqual([
    { ...reason, name: 'Cause', unit: 'days' },
    urgent,
  ])
  // It does not come back when somebody else removed it.
  expect(rename({ ...definition, fields: [urgent] })).toBeUndefined()
})

it('keeps the form that a step got while the workflow was open', () => {
  const values = { ...workflowValues(definition, main, []), name: 'Delivery' }
  const rename = editOf(
    main,
    (now: Definition) => now.workflows,
    (now, before) =>
      putWorkflow(
        now,
        workflowOf(values, before, newId, 'Start'),
        values.typeIds,
      ),
  )
  expect(rename(withForm)?.workflows).toEqual([
    {
      ...main,
      name: 'Delivery',
      transitions: [
        { from: 'open', to: 'closed', formId: 'new' },
        { from: 'closed', to: 'open' },
      ],
    },
  ])
})

it('keeps the latest settings of each option by id through a rename and reorder', () => {
  const parent = { id: 'team', label: 'Team', color: 'teal' as const }
  const child = {
    id: 'web',
    label: 'Web',
    color: 'purple' as const,
    parentId: 'team',
  }
  const field = { ...reason, kind: 'select', options: [parent, child] } as const
  const values = fieldValues(definition, field, newId)
  const updated = {
    ...child,
    disabled: true,
    color: 'pink' as const,
    extra: 'kept',
  }
  const now = { ...field, options: [parent, updated] }
  const added = { id: 'mobile', label: 'Mobile' }
  const next = fieldOf(
    { ...values, options: [added, { ...child, label: ' App ' }, parent] },
    now,
    newId,
  )
  expect(next.options).toStrictEqual([
    added,
    { ...updated, label: 'App' },
    parent,
  ])
})

it('takes no step that another form got meanwhile', () => {
  const later = putStepValues(withForm, undefined, entered, () => 'later')
  expect(later?.forms.map(({ id }) => id)).toEqual(['new', 'later'])
  expect(later?.workflows).toEqual(withForm.workflows)
})

it('saves no form for a step without a field or a type', () => {
  const type: ItemType = { ...story, fieldBindings: [{ fieldId: 'urgent' }] }
  const without: Definition = { ...definition, types: [type] }
  expect(putStepValues(without, undefined, entered, newId)).toBeUndefined()
  const none: Definition = { ...definition, types: [] }
  expect(putStepValues(none, undefined, entered, newId)).toBeUndefined()
  const [form = never()] = stepFormsOf(withForm)
  const save = editOf(form, stepFormsOf, (now, before) =>
    putStepValues(now, before, stepValues(withForm, form), newId),
  )
  expect(save(withForm)).toEqual(withForm)
  expect(save(dropStepForm(withForm, form.id))).toBeUndefined()
})

it('opens only the fields that the person took off the list', () => {
  const limited: ItemType = {
    ...story,
    fieldBindings: [{ fieldId: 'reason', readRoleIds: ['lead'] }],
  }
  const values = limitFields(accessOf(limited), [], limited.fieldBindings)
  expect(values.removed).toEqual(['reason'])
  const now: ItemType = {
    ...limited,
    fieldBindings: [
      ...limited.fieldBindings,
      { fieldId: 'urgent', writeRoleIds: ['lead'] },
    ],
  }
  const saved = putAccess({ ...definition, types: [now] }, 'story', values)
  expect(saved.types.at(0)?.fieldBindings).toEqual([
    { fieldId: 'reason' },
    { fieldId: 'urgent', writeRoleIds: ['lead'] },
  ])
  // Chosen again, it is limited as before.
  expect(limitFields(values, ['reason'], limited.fieldBindings)).toEqual(
    accessOf(limited),
  )
})

it('asks always for a field that every item of the type needs', () => {
  const strict: ItemType = {
    ...story,
    fieldBindings: [
      { fieldId: 'reason', required: true },
      { fieldId: 'urgent' },
    ],
  }
  const always = { id: 'reason', need: 'always' }
  expect(firstAsked(strict, 'reason')).toEqual(always)
  expect(firstAsked(strict, 'urgent').need).toBe('optional')
  const when = { fieldId: 'gone', equals: true }
  const row = { fieldId: 'reason', requiredWhen: when }
  expect(askedOf(row, strict)).toEqual(always)
  const old = { id: 'reason', need: 'condition', condition: when } as const
  expect(askedProblem([reason, urgent], strict, [old])).toBeUndefined()
  expect(askedProblem([reason, urgent], story, [old])).toEqual({
    kind: 'need',
    asked: old,
  })
  const form = { id: 'f', fields: [row] } as unknown as Form
  expect(askedField(old, form, strict)).toEqual({
    fieldId: 'reason',
    required: true,
  })
})

it('starts the nodes with fresh statuses', () => {
  const fresh = main.statuses
  const start = workflowValues(definition, undefined, fresh)
  // Whoever emptied the statuses first and then chose nodes.
  const values = { ...withStatuses(start, []), name: 'Nodes', nodes: true }
  expect(workflowOf(values, undefined, newId, 'Start')).toMatchObject({
    initialStatusId: 'open',
    statuses: fresh,
    nodeFlow: { nodes: [{ name: 'Start' }] },
  })
})

it('needs a status, and one to start with', () => {
  const values = workflowValues(definition, main, [])
  expect(problemsOf(values)).toEqual(new Set())
  expect(problemsOf(withStatuses(values, []))).toEqual(
    new Set(['status', 'initial']),
  )
  const lost = { ...main, initialStatusId: 'gone' }
  const opened = workflowValues(definition, lost, [])
  // Nobody chooses for the person.
  expect(opened.initialId).toBe('')
  expect(problemsOf(opened)).toEqual(new Set(['initial']))
})
