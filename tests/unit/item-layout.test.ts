import { expect, it } from 'vitest'
import { arrange } from '../../domains/work-items/src/layout'
import type { WorkItemField } from '../../domains/work-items/src/types'

const field = (id: string): WorkItemField => ({
  id,
  name: id,
  type: { kind: 'flag' },
})
const fields = ['owner', 'goal', 'cost', 'due'].map(field)
const group = (id: string, ids: string[]) => ({ id, name: id, fields: ids })
const tab = (id: string, groups: ReturnType<typeof group>[]) => ({
  id,
  name: id,
  groups,
})
const idsIn = ({ rest, tabs }: ReturnType<typeof arrange>) => ({
  rest: rest.map(({ id }) => id),
  tabs: tabs.map(({ id, groups }) => [
    id,
    groups.map((one) => [one.id, one.fields.map((shown) => shown.id)]),
  ]),
})

it('shows all fields without a layout', () => {
  expect(arrange(fields)).toEqual({ rest: fields, tabs: [] })
})

it('puts the fields into their groups, in the order of the layout', () => {
  const layout = [
    tab('plan', [group('when', ['due']), group('why', ['cost', 'goal'])]),
  ]
  expect(idsIn(arrange(fields, layout))).toEqual({
    rest: ['owner'],
    tabs: [
      [
        'plan',
        [
          ['when', ['due']],
          ['why', ['cost', 'goal']],
        ],
      ],
    ],
  })
})

it('leaves out groups and tabs without a field that this person sees', () => {
  const layout = [
    tab('links', []),
    tab('money', [group('secret', ['salary'])]),
    // No field stands in two places.
    tab('plan', [group('why', ['goal', 'salary']), group('again', ['goal'])]),
  ]
  expect(idsIn(arrange(fields, layout))).toEqual({
    rest: ['owner', 'cost', 'due'],
    tabs: [['plan', [['why', ['goal']]]]],
  })
})
