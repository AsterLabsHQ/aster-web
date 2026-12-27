import { expect, it } from 'vitest'
import type {
  Child,
  Definition,
  Field,
  Status,
  Workflow,
} from '../../domains/project-settings/src/api'
import { sameList, withColor } from '../../domains/project-settings/src/colors'
import { availableOptions } from '../../domains/project-settings/src/defaults/values'
import {
  fieldOf,
  problemsOf,
  sameFields,
  valuesOf,
} from '../../domains/project-settings/src/fields/form'
import { hasNumberFormat } from '../../domains/project-settings/src/fields/kinds'
import {
  changedPlaces,
  invalidUnit,
  savedFormat,
} from '../../domains/project-settings/src/fields/number-format'
import { issueText } from '../../domains/project-settings/src/publish/texts'
import { refusalText } from '../../domains/project-settings/src/refusal-text'
import {
  valuesOf as workflowValues,
  workflowOf,
} from '../../domains/project-settings/src/workflows/form'

const definition: Definition = {
  fields: [],
  forms: [],
  types: [],
  workflows: [],
  roles: [],
  relations: [],
}
const newId = () => 'new'

it('explains refused settings in both a save and the publish preview', () => {
  const reasons = [
    ['invalid_field', 'invalidField', 'issueFieldSettings'],
    ['invalid_field_option', 'invalidOption', 'issueOptionSettings'],
    ['invalid_workflow_status', 'invalidStatus', 'issueStatus'],
  ] as const
  for (const [code, reason, message] of reasons) {
    expect(issueText((...[key]) => key, { code })).toBe(message)
    expect(refusalText((...[key]) => key, reason)).toBe(message)
  }
})

const low = { id: 'low', label: 'Low', color: 'pink' } as const
const high = { id: 'high', label: 'High', color: 'brown' } as const
const risk: Field = {
  id: 'risk',
  key: 'risk',
  name: 'Risk',
  kind: 'multi_select',
  options: [low, high],
}

it('keeps the latest metadata and untouched colors when options move', () => {
  const current = {
    ...risk,
    options: [
      { ...low, color: 'teal', disabled: true, note: 'retired' },
      { ...high, label: 'Critical', parentId: low.id, marker: 4 },
    ],
  } as const
  const values = valuesOf(definition, risk, newId)
  const next = fieldOf(
    {
      ...values,
      options: [withColor(high, undefined), { ...low, label: 'Small' }],
    },
    current,
    newId,
  )
  expect(next.options).toStrictEqual([
    { id: 'high', label: 'Critical', parentId: 'low', marker: 4 },
    { ...low, label: 'Small', color: 'teal', disabled: true, note: 'retired' },
  ])
  expect(availableOptions(next, 'compare')).toEqual([
    { id: 'high', label: 'Small / Critical' },
    { id: 'low', label: 'Small', color: 'teal' },
  ])
  expect(sameFields(risk, current)).toBe(true)
  expect(sameFields(risk, { ...current, options: [low] })).toBe(false)
})

it('creates colored options and asks for a missing label before saving', () => {
  const values = {
    ...valuesOf(definition, undefined, newId),
    name: 'Risk',
    kind: 'select' as const,
    options: [low, { ...high, label: '' }],
  }
  expect(problemsOf(values)).toContain('optionName')
  expect(
    fieldOf({ ...values, options: [high, low] }, undefined, newId).options,
  ).toStrictEqual([high, low])
})

it('applies only changed number controls to the current draft', () => {
  const opened = { decimals: 2, unit: 'points' }
  const latest = { decimals: 6, grouping: true, unit: 'days' }
  expect(savedFormat(opened, opened, latest)).toEqual({ numberFormat: latest })
  expect(savedFormat(opened, { ...opened, unit: '  EUR ' }, latest)).toEqual({
    numberFormat: { decimals: 6, grouping: true, unit: 'EUR' },
  })
  expect(savedFormat(opened, changedPlaces(opened, '0'), latest)).toEqual({
    numberFormat: { ...latest, decimals: 0 },
  })
  expect(savedFormat(opened, changedPlaces(opened, ''), latest)).toEqual({
    numberFormat: { unit: 'days', grouping: true },
  })
  expect(savedFormat(opened, { unit: ' ' }, opened)).toStrictEqual({})
  expect(invalidUnit({ unit: '📦'.repeat(16) })).toBe(false)
  expect(invalidUnit({ unit: '📦'.repeat(17) })).toBe(true)
  expect(invalidUnit({ unit: 'kg\u2028each' })).toBe(true)
})

it('formats numbers and numeric formulas without rewriting expressions or changing kinds', () => {
  const total = {
    id: 'total',
    name: 'Cost',
    key: 'total',
    kind: 'formula',
    formula: {
      resultKind: 'number',
      expression: { op: 'field', fieldId: 'amount' },
    },
  } as const
  const numberFormat = {
    style: 'percent',
    grouping: true,
    decimals: 3,
  } as const
  const values = { ...valuesOf(definition, total, newId), numberFormat }
  expect(fieldOf(values, total, newId)).toStrictEqual({
    ...total,
    numberFormat,
  })
  expect(hasNumberFormat('formula', { resultKind: 'date' })).toBe(false)
  expect(hasNumberFormat('percentage')).toBe(false)
  const fresh = {
    ...valuesOf(definition, undefined, newId),
    numberFormat,
    name: 'Rate',
  }
  expect(fieldOf({ ...fresh, kind: 'number' }, undefined, newId)).toMatchObject(
    { numberFormat },
  )
  expect(fieldOf(fresh, undefined, newId)).not.toHaveProperty('numberFormat')
})

it('preserves compound layout, metadata and untouched child settings', () => {
  const qty = {
    id: 'qty',
    name: 'Quantity',
    kind: 'number',
    required: true,
    numberFormat: { decimals: 0 },
  } as const
  const pick = {
    id: 'pick',
    name: 'Priority',
    kind: 'select',
    options: [low, high],
  } as const
  const compound = {
    id: 'lines',
    key: 'lines',
    name: 'Lines',
    kind: 'compound',
    compoundLayout: 'list',
    children: [pick, qty],
  } as const
  const children: Child[] = [
    { ...pick, options: [withColor(low, 'blue'), high] },
    { ...qty, numberFormat: { decimals: 0, grouping: true } },
  ]
  const current = {
    ...compound,
    children: [pick, { ...qty, numberFormat: { unit: 'items' } }],
  }
  const next = fieldOf(
    { ...valuesOf(definition, compound, newId), children },
    current,
    newId,
  )
  expect(next).toStrictEqual({
    ...compound,
    children: [
      { ...pick, options: [{ ...low, color: 'blue' }, high] },
      { ...qty, numberFormat: { unit: 'items', grouping: true } },
    ],
  })
})

const open: Status = { id: 'open', name: 'Open', category: 'todo' }
const doing: Status = {
  id: 'doing',
  name: 'Working',
  category: 'in_progress',
  color: 'blue',
}
const done: Status = {
  id: 'done',
  name: 'Done',
  category: 'done',
  color: 'green',
}
const flow: Workflow = {
  id: 'flow',
  key: 'flow',
  name: 'Flow',
  initialStatusId: open.id,
  statuses: [open, doing, done],
  transitions: [
    { from: 'open', to: 'doing' },
    { from: 'doing', to: 'done', formId: 'report' },
  ],
}

it('changes and removes status colors without losing other changes or step forms', () => {
  const current = {
    ...flow,
    statuses: [
      open,
      withColor(doing, 'teal'),
      { ...done, archiveOnEnter: true },
    ],
    transitions: [
      ...flow.transitions,
      { from: 'doing', to: 'open', roleIds: ['lead'] },
    ],
  }
  const values = {
    ...workflowValues(definition, flow, []),
    statuses: [withColor(open, 'pink'), doing, withColor(done, undefined)],
  }
  expect(workflowOf(values, current, newId, 'Start')).toStrictEqual({
    ...current,
    statuses: [
      { ...open, color: 'pink' },
      { ...doing, color: 'teal' },
      { id: 'done', name: 'Done', category: 'done', archiveOnEnter: true },
    ],
  })
  expect(sameList(flow.statuses, [open, done])).toBe(false)
})

it('keeps the latest nodes and their fixed status mappings', () => {
  const nodes = {
    ...flow,
    transitions: [],
    nodeFlow: {
      startNodeId: 'plan',
      inProgressStatusId: 'doing',
      completedStatusId: 'done',
      nodes: [{ id: 'plan', name: 'Plan' }],
      edges: [],
    },
  } satisfies Workflow
  const values = {
    ...workflowValues(definition, nodes, []),
    statuses: [withColor(open, 'brown'), doing, done],
  }
  const latest = {
    ...nodes,
    nodeFlow: { ...nodes.nodeFlow, nodes: [{ id: 'plan', name: 'Review' }] },
  }
  expect(workflowOf(values, latest, newId, 'Start')).toStrictEqual({
    ...latest,
    statuses: [{ ...open, color: 'brown' }, doing, done],
  })
})
