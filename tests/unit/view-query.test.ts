import {
  applyOrder,
  orderChoices,
  orderRows,
} from '../../packages/view-query/src/order'
import { expect, it } from 'vitest'
import {
  filterKey,
  addCondition,
  changeField,
  changeOperator,
  countConditions,
  remainingConditions,
  isComplete,
  isUnknown,
  operators,
  removeItem,
  replaceCondition,
  toFilter,
  type DraftCondition,
  type DraftFilter,
  type ViewField,
  type ViewFieldType,
} from '../../packages/view-query/src/model'

function field(type: ViewFieldType, id = 'a'): ViewField {
  return {
    type,
    id,
    label: id,
    icon: 'Flag',
    filterable: true,
    sortable: false,
    groupable: false,
  }
}
const base = { id: '1', fieldId: 'a' }
const date = { year: 2024, month: 2, day: 29 }
const options = field({ kind: 'options', multiple: true, options: [] })
const values = [{ kind: 'id', id: 'x' }] as const
const conditions: DraftCondition[] = [
  ...(['is', 'isNot', 'contains', 'notContains'] as const).map((operator) => ({
    ...base,
    operator,
    text: 'test',
  })),
  ...(['eq', 'ne', 'lt', 'lte', 'gt', 'gte'] as const).map((operator) => ({
    ...base,
    operator,
    number: '-99999999999999999999.000000009',
  })),
  ...(['anyOf', 'noneOf', 'allOf'] as const).map((operator) => ({
    ...base,
    operator,
    values,
  })),
  ...(['before', 'after', 'on'] as const).map((operator) => ({
    ...base,
    operator,
    day: { kind: 'date' as const, date },
  })),
  { ...base, operator: 'between', start: date, end: date },
  { ...base, operator: 'within', period: { kind: 'next', days: 999 } },
  { ...base, operator: 'empty' },
  { ...base, operator: 'notEmpty' },
]
it.each(conditions)('publishes only complete $operator conditions', (row) => {
  const filter = { match: 'all', items: [row] } as const
  expect(isComplete(row)).toBe(true)
  expect(toFilter(filter)).toEqual(filter)
  expect(isComplete({ ...row, fieldId: undefined })).toBe(false)
  expect(isComplete({ ...base, operator: row.operator })).toBe(
    row.operator === 'empty' || row.operator === 'notEmpty',
  )
})
it('rejects malformed literals, reversed ranges and invalid periods', () => {
  for (const number of ['1e2', 'Infinity', '-', '1.2.3', '', '3 '])
    expect(isComplete({ ...base, operator: 'gte', number })).toBe(false)
  for (const days of [0, 1000, 1.5])
    expect(
      isComplete({
        ...base,
        operator: 'within',
        period: { kind: 'last', days },
      }),
    ).toBe(false)
  expect(
    isComplete({
      ...base,
      operator: 'between',
      start: date,
      end: { ...date, day: 20 },
    }),
  ).toBe(false)
  expect(
    isComplete({
      ...base,
      operator: 'on',
      day: { kind: 'date', date: { ...date, year: 2023 } },
    }),
  ).toBe(false)
  expect(isComplete({ ...base, operator: 'anyOf', values: [] })).toBe(false)
  expect(isComplete({ ...base, operator: 'contains', text: '' })).toBe(false)
})
it('keeps compatible values and clears incompatible choices', () => {
  const text = { ...base, operator: 'is', text: 'ok' } as const
  expect(
    changeField(text, field({ kind: 'text' }), field({ kind: 'text' }, 'b')),
  ).toEqual({ ...text, fieldId: 'b' })
  expect(changeOperator(text, 'contains')).toEqual({
    ...text,
    operator: 'contains',
  })
  expect(changeOperator(text, 'empty')).toEqual({ ...base, operator: 'empty' })
  expect(
    changeField(text, field({ kind: 'text' }), field({ kind: 'number' }, 'b')),
  ).toEqual({ id: '1', fieldId: 'b', operator: 'eq' })
  const chosen = { ...base, operator: 'anyOf', values } as const
  expect(changeField(chosen, options, field(options.type, 'b'))).toEqual({
    id: '1',
    fieldId: 'b',
    operator: 'anyOf',
  })
  expect(changeOperator(chosen, 'noneOf')).toEqual({
    ...chosen,
    operator: 'noneOf',
  })
  expect(operators(options)).toContain('allOf')
  expect(
    operators(field({ kind: 'options', multiple: false, options: [] })),
  ).not.toContain('allOf')
  expect(isUnknown(chosen, options)).toBe(true)
  expect(isUnknown(chosen, undefined)).toBe(true)
})
it('counts draft groups towards the limit but submits only populated groups', () => {
  const draft: DraftFilter = {
    match: 'any',
    items: [{ id: 'g', match: 'all', conditions: [] }],
  }
  const next = addCondition(addCondition(draft, base, 'g'), { id: '2' })
  expect(countConditions(next)).toBe(2)
  expect(remainingConditions(next, 4)).toBe(1)
  expect(remainingConditions(next, 3)).toBe(0)
  expect(remainingConditions(next, 2)).toBe(0)
  expect(toFilter(next)).toEqual({ match: 'any', items: [] })
  const done = { ...base, operator: 'empty' } as const
  const edited = replaceCondition(next, done)
  expect(toFilter(edited).items).toEqual([
    { id: 'g', match: 'all', conditions: [done] },
  ])
  expect(toFilter(removeItem(edited, '1')).items).toEqual([])
  expect(removeItem(edited, 'g').items).toEqual([{ id: '2' }])
  expect(countConditions(draft)).toBe(0)
})

it('compares incoming filters by value while preserving item order', () => {
  const a = { ...base, operator: 'empty' } as const
  const b = { ...a, id: '2' }
  const key = filterKey({ match: 'any', items: [a, b] })
  expect(
    filterKey({
      items: [{ operator: 'empty', fieldId: 'a', id: '1' }, b],
      match: 'any',
    }),
  ).toBe(key)
  expect(filterKey({ match: 'any', items: [b, a] })).not.toBe(key)
})

it('publishes only filled rows and leaves the other ordering intact', () => {
  const query = {
    text: 'plan',
    filter: { match: 'all', items: [] },
    sort: [{ fieldId: 'a', direction: 'descending' }],
    group: ['b'],
  } as const
  const draft = [
    { id: '1', direction: 'ascending' },
    { id: '2', fieldId: 'c', direction: 'ascending' },
  ] as const
  expect(
    applyOrder(query, 'sort', [...draft, ...orderRows(query, 'sort')]),
  ).toEqual({
    ...query,
    sort: [{ fieldId: 'c', direction: 'ascending' }, ...query.sort],
  })
  expect(
    applyOrder(query, 'group', [...draft, ...orderRows(query, 'group')]),
  ).toEqual({ ...query, group: ['c', 'b'] })
})
it('offers eligible fields once and keeps the current selection', () => {
  const a = { ...options, sortable: true }
  const b = { ...options, id: 'b', groupable: true }
  const c = { ...options, id: 'c', sortable: true, groupable: true }
  const row = { id: '0', fieldId: 'a', direction: 'descending' } as const
  const rows = [row, { ...row, id: '1', fieldId: 'c' }]
  expect(orderChoices([a, b, c], 'sort', rows, row)).toEqual([a])
  expect(orderChoices([a, b, c], 'group', rows, row)).toEqual([b])
})
