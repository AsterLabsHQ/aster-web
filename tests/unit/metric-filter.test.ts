import { describe, expect, it } from 'vitest'
import type { ViewFilter } from '../../packages/view-query/src/model'
import { filterInput } from '../../domains/metrics/src/editor/filter'
import { openFilter } from '../../domains/metrics/src/editor/read-filter'

const fields = [
  { id: 'cost', kind: 'number', name: 'Cost' },
  { id: 'date', kind: 'date', name: 'Time' },
  { id: 'description', kind: 'text', name: 'Description' },
  { id: 'flag', kind: 'boolean', name: 'Flag' },
  {
    id: 'priority',
    kind: 'select',
    name: 'Priority',
    options: [
      { id: '1', label: 'Urgent' },
      { id: '2', label: 'Routine' },
    ],
  },
]

describe('metric filters', () => {
  it('returns small numbers in plain notation for the list editor', () => {
    const input = { fieldId: 'cost', operator: 'lte' as const, value: -1.45e-9 }
    const reopened = openFilter(input, fields)
    expect(reopened?.items[0]).toMatchObject({ number: '-0.00000000145' })
    if (!reopened) throw Error('EXPECTED_FILTER')
    expect(filterInput(reopened, fields)).toEqual(input)
  })

  it('keeps filters the list editor would discard read-only', () => {
    expect(
      openFilter({ fieldId: 'description', operator: 'eq', value: '' }, fields),
    ).toBeUndefined()
    expect(
      openFilter(
        {
          all: [
            { fieldId: 'date', operator: 'gte', value: '2026-01-09' },
            { fieldId: 'date', operator: 'lte', value: '2026-01-08' },
          ],
        },
        fields,
      ),
    ).toBeUndefined()
  })

  it('uses option labels, includes missing values in negative comparisons, and keeps typed operands', () => {
    const view: ViewFilter = {
      match: 'all',
      items: [
        {
          id: 'row0',
          fieldId: 'priority',
          operator: 'noneOf',
          values: [
            { kind: 'id', id: '1' },
            { kind: 'id', id: '2' },
          ],
        },
        {
          id: 'row1',
          match: 'any',
          conditions: [
            {
              id: 'row1-0',
              fieldId: 'flag',
              operator: 'anyOf',
              values: [{ kind: 'id', id: 'false' }],
            },
            { id: 'row1-1', fieldId: 'cost', operator: 'gte', number: '10.5' },
          ],
        },
        {
          id: 'row2',
          fieldId: 'date',
          operator: 'between',
          start: { year: 2026, month: 1, day: 1 },
          end: { year: 2026, month: 1, day: 31 },
        },
      ],
    }
    const saved = filterInput(view, fields)
    expect(saved).toEqual({
      all: [
        {
          any: [
            { fieldId: 'priority', operator: 'is_empty' },
            {
              all: [
                { fieldId: 'priority', operator: 'ne', value: 'Urgent' },
                { fieldId: 'priority', operator: 'ne', value: 'Routine' },
              ],
            },
          ],
        },
        {
          any: [
            { fieldId: 'flag', operator: 'eq', value: false },
            { fieldId: 'cost', operator: 'gte', value: 10.5 },
          ],
        },
        {
          all: [
            { fieldId: 'date', operator: 'gte', value: '2026-01-01' },
            { fieldId: 'date', operator: 'lte', value: '2026-01-31' },
          ],
        },
      ],
    })
    if (typeof saved === 'string') throw Error('EXPECTED_FILTER')
    expect(openFilter(saved, fields)).toEqual(view)
  })

  it('refuses unsupported conditions instead of dropping them', () => {
    const unsupported: ViewFilter = {
      match: 'all',
      items: [
        { id: 'a', fieldId: 'date', operator: 'on', day: { kind: 'today' } },
        { id: 'b', fieldId: 'description', operator: 'notContains', text: 'x' },
        {
          id: 'c',
          fieldId: 'cost',
          operator: 'gt',
          number: '9007199254740993',
        },
        { id: 'd', fieldId: 'gone', operator: 'empty' },
      ],
    }
    for (const item of unsupported.items)
      expect(filterInput({ match: 'all', items: [item] }, fields)).toBe(
        'unsupported',
      )
    expect(
      openFilter({ fieldId: 'cost', operator: 'ne', value: 1 }, fields),
    ).toBeUndefined()
    const tooMany: ViewFilter = {
      match: 'all',
      items: Array.from({ length: 64 }, (_, i) => ({
        id: String(i),
        fieldId: 'date',
        operator: 'empty',
      })),
    }
    expect(filterInput(tooMany, fields)).toBe('limit')
  })
})
