import { expect, it } from 'vitest'
import type {
  Definition,
  ItemType,
  WorkflowSelectionRule,
} from '../../domains/project-settings/src/api'
import {
  typeOf,
  typeValuesIn,
  valuesOf,
} from '../../domains/project-settings/src/types/form'
import { lineChoices } from '../../domains/project-settings/src/types/lines'
import {
  newRule,
  selectionFields,
  selectionIn,
  selectionOf,
  selectionProblem,
  unusedFields,
} from '../../domains/project-settings/src/types/selection'
import { toNewRecord } from '../../domains/work-items/src/create/definition'
import type { WorkItemValue } from '../../domains/work-items/src/types'

const urgent = { fieldId: 'urgent', equals: true }
const big = { fieldId: 'size', equals: 'big' }
const first = { id: 'quick', workflowId: 'fast', conditions: [urgent] }
const line = { id: 'store', workflowId: 'normal', businessLineKey: 'shop' }
const type: ItemType = {
  id: 'story',
  key: 'story',
  name: 'Story',
  roleIds: [],
  workflowIds: ['normal', 'fast'],
  defaultWorkflowId: 'normal',
  workflowSelectionRules: [first, line],
  fieldBindings: [
    { fieldId: 'urgent' },
    { fieldId: 'size' },
    { fieldId: 'group', readGroupIds: ['team'] },
    { fieldId: 'role', readRoleIds: ['owner'] },
  ],
}
const definition: Definition = {
  types: [type],
  roles: [],
  forms: [],
  relations: [],
  workflows: type.workflowIds.map((id) => ({
    id,
    key: id,
    name: id,
    initialStatusId: '',
    statuses: [],
    transitions: [],
  })),
  fields: [
    { id: 'urgent', key: 'urgent', name: 'Urgent', kind: 'boolean' },
    {
      id: 'size',
      key: 'size',
      name: 'Size',
      kind: 'select',
      options: [
        { id: 'old', label: 'Old', disabled: true },
        { id: 'gone', label: 'Gone', parentId: 'old' },
        { id: 'all', label: 'All' },
        { id: 'big', label: 'Big', parentId: 'all', color: 'pink' },
      ],
    },
    { id: 'group', key: 'group', name: 'Group only', kind: 'boolean' },
    { id: 'role', key: 'role', name: 'Role only', kind: 'boolean' },
    { id: 'extra', key: 'extra', name: 'New binding', kind: 'boolean' },
  ],
}
const { workflows } = definition
const entered = valuesOf(definition, type)
const fields = selectionFields(definition, type, entered.fieldIds)

it('requires a default even with one workflow and rebases unrelated type edits', () => {
  expect(
    selectionProblem({ workflowId: '' }, fields, workflows.slice(0, 1)),
  ).toEqual({ kind: 'default' })
  const latest = {
    ...entered,
    name: 'New name',
    offered: false,
    sprint: true,
    sprintRelationIds: ['work'],
  }
  const edit = { ...entered, workflowSelectionRules: [line] }
  expect(typeValuesIn(entered, edit, latest)).toEqual({
    ...latest,
    workflowSelectionRules: [line],
  })
  expect(typeValuesIn(entered, { ...edit, name: 'My name' }, latest).name).toBe(
    'My name',
  )
})

it('keeps current rule and condition metadata when keeping locally edited rules', () => {
  const latest = { ...first, extra: 8, conditions: [{ ...urgent, meta: true }] }
  const edited = {
    ...first,
    extra: 5,
    conditions: [{ ...urgent, equals: false }],
  }
  const saved = typeOf(
    { ...entered, workflowSelectionRules: [edited] },
    { ...type, workflowSelectionRules: [latest] },
    () => 'new',
  )
  expect(saved.workflowSelectionRules).toEqual([
    { ...latest, conditions: [{ ...urgent, equals: false, meta: true }] },
  ])
})

it('offers public fields once per rule, including new bindings and only enabled leaf options', () => {
  expect(fields.map(({ id }) => id)).toEqual(['urgent', 'size'])
  expect(fields[1]?.options).toEqual([
    { id: 'big', label: 'All / Big', color: 'pink' },
  ])
  expect(selectionFields(definition, type, ['extra'])).toEqual([
    definition.fields[4],
  ])
  expect(newRule('quick', workflows, fields, 'normal')).toEqual(first)
  expect(unusedFields(fields, [urgent])).toEqual([fields[1]])
  expect(unusedFields(fields, [urgent, big], urgent)).toEqual([fields[0]])
})

it('preserves order, hidden parts and line-only rules and removes all rules only on request', () => {
  const special = {
    ...first,
    extra: { name: 'Preserve' },
    conditions: [{ ...urgent, hint: true }],
  }
  const before = {
    ...type,
    workflowSelectionRules: [special, line],
    unrelated: { enabled: true },
  }
  const values = valuesOf(definition, before)
  const next = typeOf(
    {
      ...values,
      workflowId: 'fast',
      workflowSelectionRules: values.workflowSelectionRules?.toReversed() ?? [],
    },
    before,
    () => 'new',
  )
  expect(next).toEqual({
    ...before,
    defaultWorkflowId: 'fast',
    workflowSelectionRules: [line, special],
  })
  expect(
    typeOf({ ...values, workflowSelectionRules: [] }, before, () => 'new'),
  ).not.toHaveProperty('workflowSelectionRules')
  expect(selectionProblem(values, fields, workflows)).toBeUndefined()
})

it('uses the latest untouched decision and requires a choice between conflicting orders', () => {
  const original = selectionOf(type)
  const saved = { ...original, workflowSelectionRules: [line] }
  const edited = { ...original, workflowSelectionRules: [line, first] }
  expect(selectionIn(original, original, saved)).toEqual({
    value: saved,
    conflict: false,
  })
  expect(
    selectionIn(original, { ...original, workflowId: 'fast' }, saved),
  ).toEqual({ value: { ...saved, workflowId: 'fast' }, conflict: false })
  expect(selectionIn(original, edited, saved)).toEqual({
    value: edited,
    conflict: true,
  })
  expect(selectionIn(saved, edited, saved)).toEqual({
    value: edited,
    conflict: false,
  })
  expect(selectionIn(saved, saved, saved)).toEqual({
    value: saved,
    conflict: false,
  })
})

it('flags missing workflows, unavailable answers, repeated fields and the server limits', () => {
  const check = (...rules: WorkflowSelectionRule[]) =>
    selectionProblem(
      { ...entered, workflowSelectionRules: rules },
      fields,
      workflows,
    )
  expect(check(line, { ...first, workflowId: 'gone' })).toEqual({
    kind: 'workflow',
    number: 2,
  })
  expect(selectionProblem({ workflowId: 'gone' }, fields, workflows)).toEqual({
    kind: 'default',
  })
  for (const conditions of [
    [],
    [urgent, urgent],
    [{ ...big, equals: 'gone' }],
    [{ ...urgent, fieldId: 'role' }],
  ]) {
    expect(check(line, { ...first, conditions })).toEqual({
      kind: 'condition',
      number: 2,
    })
  }
  expect(check(first, first)).toEqual({ kind: 'rules' })
  const many = Array.from({ length: 40 }, (_, i) => ({
    ...line,
    id: String(i),
  }))
  expect(check(...many)).toBeUndefined()
  expect(check(...many, first)).toEqual({ kind: 'rules' })
  const flags = Array.from({ length: 9 }, (_, i) => ({
    id: String(i),
    key: String(i),
    name: String(i),
    kind: 'boolean' as const,
  }))
  const test = (count: number) =>
    selectionProblem(
      {
        ...entered,
        workflowSelectionRules: [
          {
            ...first,
            conditions: flags
              .slice(0, count)
              .map(({ id }) => ({ fieldId: id, equals: false })),
          },
        ],
      },
      flags,
      workflows,
    )
  expect(test(8)).toBeUndefined()
  expect(test(9)).toEqual({ kind: 'condition', number: 1 })
})

it('names every matching business line and keeps retired keys out of new choices', () => {
  const active = { routingKey: 'shop', effectiveActive: true }
  const choices = lineChoices(
    [
      { id: 'team', name: 'Team', effectiveActive: true },
      { id: 'east', name: 'East', parentId: 'team', ...active },
      { id: 'west', name: 'West', ...active },
      { id: 'old', name: 'Old', routingKey: 'past', effectiveActive: false },
    ],
    new Intl.ListFormat('en', { type: 'disjunction' }),
    (name) => name + ' (inactive)',
  )
  expect(choices.items).toEqual([
    { kind: 'option', id: 'shop', label: 'Team / East or West' },
  ])
  expect(choices.byKey.get('past')?.label).toBe('Old (inactive)')
})

it('leaves the workflow to the server, including when a submitted value matches a rule', () => {
  const form = {
    configRevision: 3,
    fields: [
      {
        id: 'urgent',
        name: 'Urgent',
        kind: 'boolean' as const,
        readOnly: false,
      },
    ],
    requiredRoleIds: [],
    canAssignRoles: false,
    workflows,
    workflowSelectionRules: [first, line],
    defaultWorkflowId: 'normal',
  }
  const item = {
    id: type.id,
    name: type.name,
    isTask: false,
    fields: form.fields,
  }
  const changed = new Map<string, WorkItemValue>([
    ['title', { kind: 'text', text: 'Launch' }],
    ['field/urgent', { kind: 'flag', on: true }],
  ])
  expect(toNewRecord(form, item, changed)).toEqual({
    title: 'Launch',
    typeId: 'story',
    configRevision: 3,
    change: { values: { urgent: true } },
  })
})
