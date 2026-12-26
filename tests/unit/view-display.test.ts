import { expect, test } from 'vitest'
import type {
  WorkItem,
  WorkItemSchema,
} from '../../domains/work-items/src/types'
import {
  calendarScale,
  chartScale,
  colorFields,
  itemColor,
} from '../../domains/work-items/src/view-display'

const options = [{ id: 'high', label: 'High', hue: 'red' as const }]
const priority = {
  id: 'priority',
  name: 'Priority',
  type: { kind: 'options' as const, multiple: false, options },
}
const schema: WorkItemSchema = {
  statuses: [{ id: 'done', label: 'Done', hue: 'green', done: true }],
  fields: [
    priority,
    {
      id: 'areas',
      name: 'Areas',
      type: { kind: 'options', multiple: true, options },
    },
    { id: 'due', name: 'Due', type: { kind: 'date' } },
  ],
  roles: {},
  card: [],
  kind: 'Story',
  people: {
    me: 'lee',
    find: () => undefined,
    search: () => Promise.resolve([]),
    resolve: () => Promise.resolve(new Map()),
  },
}
const item: WorkItem = {
  id: 'one',
  key: 'WEB-1',
  type: 'requirement',
  title: 'One',
  status: 'done',
  values: new Map([['priority', { kind: 'ids', ids: ['high'] }]]),
}

test('an item has the color of its status or of the one option of a field', () => {
  expect(colorFields(schema)).toEqual([priority])
  expect(itemColor(item, { schema }, undefined)).toBeUndefined()
  expect(itemColor(item, { schema }, 'status')?.value?.label).toBe('Done')
  expect(itemColor(item, { schema }, 'priority')).toEqual({
    value: options[0],
    field: priority,
  })
  // The field is still named, so an item without a color explains itself.
  expect(
    itemColor({ ...item, values: new Map() }, { schema }, 'priority'),
  ).toEqual({ value: undefined, field: priority })
  for (const gone of ['areas', 'due', 'removed'])
    expect(itemColor(item, { schema }, gone)).toBeUndefined()
})

test('each view shows the saved scale as well as it can', () => {
  expect(chartScale({})).toBe('day')
  expect(chartScale({ scale: 'year' })).toBe('year')
  expect(calendarScale({})).toBe('month')
  expect(calendarScale({ scale: 'week' })).toBe('week')
  expect(calendarScale({ scale: 'year' })).toBe('month')
})
