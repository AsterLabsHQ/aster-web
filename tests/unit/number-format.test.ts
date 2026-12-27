import { formatNumber } from '@aster/platform'
import {
  canSendNumber,
  canSendFilter,
} from '../../packages/view-query/src/number-input'
import { expect, it } from 'vitest'
import {
  describeCreateForm,
  toNewRecord,
} from '../../domains/work-items/src/create/definition'
import {
  lineChange,
  lineState,
  type LineForm,
} from '../../domains/work-items/src/create/lines'
import { isAmount } from '../../domains/work-items/src/fields/numbers'
import type { RecordCreateForm } from '../../domains/work-items/src/record/api'

it('keeps every formula digit and rounds only for display, including a carry across the point', () => {
  const exact = '9007199254740993.000000000000000000000015'
  expect(formatNumber(exact, undefined)).toBe(exact)
  expect(formatNumber(exact, { grouping: true })).toBe(
    '9,007,199,254,740,993.000000000000000000000015',
  )
  expect(
    formatNumber('-999999.995', { grouping: true, decimals: 2, unit: 'EUR' }),
  ).toBe('-1,000,000.00 EUR')
  expect(formatNumber('1.005', { decimals: 2 })).toBe('1.01')
  expect(formatNumber('-0.0000049', { decimals: 3 })).toBe('0.000')
  expect(formatNumber('9.5', { decimals: 0 })).toBe('10')
  expect(formatNumber('3.4', { decimals: 6, unit: 'kg' })).toBe('3.400000 kg')
  expect(formatNumber('0.1250', { style: 'percent' })).toBe('12.50%')
  expect(
    formatNumber('-0.000000000000000000000015', { style: 'percent' }),
  ).toBe('-0.0000000000000000000015%')
  expect(
    formatNumber('15', { style: 'percent', grouping: true, decimals: 1 }),
  ).toBe('1,500.0%')
})

it('formats decimal filter text without accepting a rounded query value', () => {
  expect(canSendNumber('+.2500')).toBe(true)
  expect(canSendNumber('9007199254740993')).toBe(false)
  expect(canSendNumber('0.1234567890123456789')).toBe(false)
  const row = {
    id: 'one',
    fieldId: 'sum',
    operator: 'gte' as const,
    number: '-99999999999999999999.000000009',
  }
  expect(canSendFilter({ match: 'all', items: [row] })).toBe(false)
  expect(
    canSendFilter({
      match: 'any',
      items: [{ id: 'group', match: 'any', conditions: [row] }],
    }),
  ).toBe(false)
  expect(
    canSendFilter({ match: 'all', items: [{ ...row, number: '-.25' }] }),
  ).toBe(true)
  expect(formatNumber('-.25', { style: 'percent' })).toBe('-25%')
  expect(formatNumber('+0.25', { style: 'percent' })).toBe('25%')
})

const numberFormat = { decimals: 1, style: 'percent' as const }
const form: RecordCreateForm = {
  configRevision: 7,
  canAssignRoles: false,
  requiredRoleIds: [],
  fields: [
    { id: 'cost', name: 'Cost', kind: 'number', readOnly: false, numberFormat },
  ],
}
const type = { id: 'story', name: 'Story', fields: [], isTask: false }
it('sends the plain decimal entered into a formatted field and rejects a lossy input', () => {
  const raw = '123456789.000005'
  expect(isAmount(raw, undefined)).toBe(true)
  expect(isAmount('1234567890.000005', undefined)).toBe(false)
  const values = new Map([['field/cost', { kind: 'text' as const, text: raw }]])
  const { fieldsFor } = describeCreateForm(form, type, {
    owner: 'Owner',
    schedule: 'Date',
    estimate: 'Hours',
  })
  expect(fieldsFor(values)[0]?.type).toMatchObject({
    kind: 'number',
    numberFormat,
  })
  const changes = toNewRecord(form, type, values)?.change
  expect(changes).toEqual({ values: { cost: 123456789.000005 } })
  expect(JSON.stringify(changes)).toContain(raw)
})

const lines: LineForm = {
  createMode: 'optional',
  directoryRevision: 4,
  defaultBusinessLineId: 'east',
  options: [
    { id: 'east', name: 'East' },
    { id: 'support', name: 'Support', parentId: 'east' },
  ],
}
const choice = { id: 'support', label: 'East / Support' }
it('binds line choices and an explicit opt-out to the directory seen on the form, leaving routing to the server', () => {
  const change = (value?: typeof choice | null) =>
    toNewRecord({ ...form, businessLine: lines }, type, new Map(), value)
      ?.change
  const expectedBusinessLineDirectoryRevision = 4
  const unconfigured = { ...lines, assignmentOnly: true as const }
  expect(lineChange(unconfigured, undefined)).toEqual({})
  expect(lineChange(unconfigured, choice)).toEqual({
    expectedBusinessLineDirectoryRevision,
    businessLineId: 'support',
  })
  expect(change()).toEqual({ expectedBusinessLineDirectoryRevision })
  expect(change(choice)).toEqual({
    expectedBusinessLineDirectoryRevision,
    businessLineId: 'support',
  })
  expect(change(null)).toEqual({
    expectedBusinessLineDirectoryRevision,
    skipBusinessLineDefault: true,
  })
  expect(lineState(lines, undefined, true).picked?.label).toBe('East')
  expect(lineState(lines, choice, true).picked?.label).toBe(choice.label)
  expect(lineState(lines, null, true).missing).toBe(true)
  expect(lineState({ ...lines, options: [] }, choice, false).lost).toBe(true)
  expect(lineState(undefined, choice, false).lost).toBe(true)
  expect(
    lineState(
      { ...lines, defaultIssue: 'business_line_default_unavailable' },
      undefined,
      false,
    ).issue,
  ).toBe(true)
})
