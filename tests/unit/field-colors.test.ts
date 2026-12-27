import { expect, it } from 'vitest'
import { kindOf } from '../../domains/work-items/src/fields'
import { toChoice } from '../../domains/work-items/src/fields/choices'
import type { RecordType } from '../../domains/work-items/src/record/api'
import {
  describeField,
  describeType,
  statusesIn,
  stepForm,
  toRecordChange,
} from '../../domains/work-items/src/record/definition'
import { statusHue } from '../../domains/work-items/src/record/hues'
import { peopleOf } from '../../domains/work-items/src/record/members'
import { columnsOf } from '../../domains/work-items/src/records/groups'
import { optionHue } from '../../packages/ui/src/option-hue'
import { record } from '../browser/records'

const colors = [
  'gray',
  'red',
  'orange',
  'yellow',
  'green',
  'teal',
  'blue',
  'purple',
  'pink',
  'brown',
] as const
const options = colors.map((color, index) => ({
  id: 'a' + String(index),
  label: 'Area ' + String(index),
  color,
}))
const field = {
  id: 'area',
  name: 'Area',
  kind: 'multi_select',
  options,
} as const
const type: RecordType = {
  id: 'story',
  name: 'Story',
  isTask: false,
  fields: [field],
  workflow: {
    statuses: [
      { id: 'new', name: 'New', category: 'todo', color: 'pink' },
      { id: 'done', name: 'Done', category: 'done', color: 'brown' },
    ],
    transitions: [{ from: 'new', to: 'done' }],
  },
}
const names = { owner: 'Owner', schedule: 'Schedule', estimate: 'Estimate' }
const people = peopleOf([], 'me')
const reading = {
  t: () => '',
  people,
  personOf: () => undefined,
  dates: { month: () => '', date: () => '', range: () => '' },
}

it('uses all ten published colors and preserves category cues when no color is set', () => {
  expect(colors.map(optionHue)).toEqual(colors)
  expect(colors.map((color) => statusHue(color, 'done'))).toEqual(colors)
  expect(optionHue(undefined)).toBeUndefined()
  expect(
    ['todo', 'in_progress', 'done'].map((category) =>
      statusHue(undefined, category),
    ),
  ).toEqual(['gray', 'blue', 'green'])
})

it('keeps the same labeled choices in tables, filters, form pickers and step writes', () => {
  const values = { area: ['a8', 'a9'] }
  const data = describeField(field, type, { values })
  if (data?.shown.type.kind !== 'options') throw Error('OPTIONS_MISSING')
  const kind = kindOf(data.shown.type)
  const shown = [
    { id: 'a8', label: 'Area 8', hue: 'pink' },
    { id: 'a9', label: 'Area 9', hue: 'brown' },
  ]
  expect(kind.display(data.value, reading)).toEqual({
    kind: 'options',
    options: shown,
  })
  const choices = data.shown.type.options.map(toChoice)
  const [filter] = kind.queries(data.shown, reading)
  expect(filter?.type).toEqual({
    kind: 'options',
    multiple: true,
    options: choices,
  })
  expect(kind.column?.edit?.(data.shown, reading)).toMatchObject({
    kind: 'options',
    choices: data.shown.type.options,
  })
  const snapshot = {
    ...record,
    values,
    flowTransitions: [
      {
        from: record.status,
        to: 'done',
        form: { name: 'Finish', fields: [field] },
      },
    ],
  }
  const form = stepForm('done', snapshot, type)
  if (!form) throw Error('STEP_FORM_MISSING')
  expect(form.fields.at(0)?.type).toEqual(data.shown.type)
  expect(
    toRecordChange({ record: snapshot, fields: [] }, type, {
      status: 'done',
      from: record.status,
      values: form.values,
    }),
  ).toEqual({ status: 'done', transitionValues: values })
})

it('uses only the selected workflow for pinned status colors, even when status IDs overlap', () => {
  const pinned = { ...record, workflowId: 'review' }
  const statuses = record.workflow.statuses.map((status) => ({
    ...status,
    color: 'brown' as const,
  }))
  const published = { id: 'review', statuses }
  const defaultType = {
    workflow: {
      ...record.workflow,
      statuses: statuses.map((status) => ({
        ...status,
        color: 'pink' as const,
      })),
    },
  }
  const hues = (id: string, statusColor?: string | null) =>
    statusesIn(
      { ...pinned, ...(statusColor !== undefined && { statusColor }) },
      defaultType,
      { ...published, id },
    ).map(({ hue }) => hue)
  // A mutation omits colors. An item read decides its own current color, even none.
  expect(hues('review')).toEqual(['brown', 'brown', 'brown'])
  expect(hues('review', 'purple')).toEqual(['purple', 'brown', 'brown'])
  expect(hues('review', null)).toEqual(['gray', 'brown', 'brown'])
  expect(hues('retired', 'teal')).toEqual(['teal', 'blue', 'green'])
})

it('colors board columns from field metadata and the current status of pinned workflows', () => {
  const schema = {
    ...describeType(type, names, false),
    people,
    kind: type.name,
  }
  const groups = columnsOf(type, schema, 'field/area', [], [], reading.t)
  expect(groups.filter((group) => !group.blank).map(({ hue }) => hue)).toEqual(
    colors,
  )
  const statuses = columnsOf(
    type,
    schema,
    'status',
    [],
    [
      {
        key: 'done',
        statusName: 'Released',
        statusCategory: 'done',
        statusColor: 'teal',
        count: 1,
      },
      {
        key: 'old',
        statusName: 'Waiting',
        statusCategory: 'todo',
        statusColor: 'brown',
        count: 1,
      },
    ],
    reading.t,
  )
  expect(statuses.map(({ title, hue }) => [title, hue])).toEqual([
    ['New', 'pink'],
    ['Released', 'teal'],
    ['Waiting', 'brown'],
  ])
})
