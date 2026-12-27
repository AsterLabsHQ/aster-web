import type { Choice } from '@aster/ui'
import type { ViewField, ViewSort } from '@aster/view-query'
import type {
  MetricDimension,
  MetricDisplay,
  MetricMeasure,
  MetricSort,
} from '../data/api'
import type { MetricLabels } from './labels'
import {
  dimensionName,
  measureName,
  type MetricField,
  type MetricNames,
} from './names'

export const kinds = [
  'bar',
  'horizontal_bar',
  'line',
  'area',
  'donut',
  'indicator',
  'table',
] as const
export type Kind = (typeof kinds)[number]
export type Measure = Exclude<MetricMeasure, { operation: 'formula' }>
export const operations = ['count', 'sum', 'avg', 'min', 'max'] as const
export const periods = ['day', 'week', 'month', 'quarter'] as const
const properties = [
  'created_at',
  'updated_at',
  'start_date',
  'due_date',
] as const

export function fieldChoice(id: string, label: string): Choice {
  return { kind: 'option', id, label }
}

export function periodOf(group: Exclude<MetricDimension, { kind: 'project' }>) {
  return group.granularity ?? 'day'
}

export function fits(
  kind: MetricDisplay['type'],
  dimensions: number,
  measures: number,
) {
  switch (kind) {
    case 'bar':
    case 'horizontal_bar':
    case 'line':
    case 'area':
      return dimensions === 1 || dimensions === 2
    case 'indicator':
      return dimensions === 0 && measures === 1
    case 'donut':
      return dimensions === 1 && measures === 1
    case 'table':
      return true
    case 'pivot':
    case 'funnel':
      return false
  }
}

export function dimensionsFor(
  fields: readonly MetricField[],
): MetricDimension[] {
  return [
    ...properties.map((property): MetricDimension => ({
      kind: 'property',
      property,
      granularity: 'month',
    })),
    ...fields
      .filter((field) => ['select', 'boolean', 'date'].includes(field.kind))
      .map((field): MetricDimension => ({
        kind: 'column',
        columnId: field.id,
        ...(field.kind === 'date' && { granularity: 'month' }),
      })),
  ]
}

export function dimensionId(group: MetricDimension): string {
  if (group.kind === 'property') return 'date/' + group.property
  if (group.kind === 'column') return group.columnId
  return 'project/'
}

export function numericFields(fields: readonly MetricField[]) {
  return fields.filter(
    (field) => field.kind === 'number' || field.kind === 'percentage',
  )
}

export function supportedFields(fields: readonly MetricField[]) {
  return fields.filter((field) =>
    ['select', 'boolean', 'date', 'number', 'percentage', 'text'].includes(
      field.kind,
    ),
  )
}

function filterField(field: MetricField, labels: MetricLabels): ViewField {
  const base = {
    id: field.id,
    label: field.name,
    filterable: true,
    sortable: false,
    groupable: false,
  }
  if (field.kind === 'number' || field.kind === 'percentage')
    return { ...base, icon: 'Hash', type: { kind: 'number' } }
  if (field.kind === 'date')
    return { ...base, icon: 'Calendar', type: { kind: 'date' } }
  if (field.kind === 'text')
    return { ...base, icon: 'FileText', type: { kind: 'text' } }
  const values =
    field.kind === 'boolean'
      ? [
          { id: 'true', label: labels.yes },
          { id: 'false', label: labels.no },
        ]
      : (field.options ?? [])
  return {
    ...base,
    icon: 'List',
    type: {
      kind: 'options',
      multiple: false,
      options: values.map((option) => ({
        kind: 'option',
        id: option.id,
        label: option.label,
      })),
    },
  }
}

function measureId(measure: MetricMeasure) {
  return 'measure/' + measure.id
}

export function openOrder(sort: MetricSort | undefined): ViewSort[] {
  if (!sort) return []
  return [
    {
      fieldId:
        'measureId' in sort
          ? 'measure/' + sort.measureId
          : 'dimension/' + String(sort.dimension),
      direction: sort.direction === 'asc' ? 'ascending' : 'descending',
    },
  ]
}

export function orderInput(
  sort: ViewSort,
  measures: Measure[],
  dimensions: MetricDimension[],
): MetricSort | undefined {
  if (!dimensions.length) return
  const direction = sort.direction === 'ascending' ? 'asc' : 'desc'
  const measure = measures.find((item) => measureId(item) === sort.fieldId)
  if (measure) return { measureId: measure.id, direction }
  const dimension = dimensions.findIndex(
    (_, index) => 'dimension/' + String(index) === sort.fieldId,
  )
  if (dimension >= 0) return { dimension, direction }
  return
}

export function toolbarFields(
  fields: readonly MetricField[],
  measures: Measure[],
  dimensions: MetricDimension[],
  names: MetricNames,
  labels: MetricLabels,
): ViewField[] {
  const filters = fields.map((field) => filterField(field, labels))
  if (!dimensions.length) return filters
  const base = { sortable: true, filterable: false, groupable: false }
  return [
    ...filters,
    ...measures.map((item): ViewField => ({
      ...base,
      icon: 'Hash',
      type: { kind: 'number' },
      id: measureId(item),
      label: measureName(item, names, labels),
    })),
    ...dimensions.map((group, index): ViewField => ({
      ...base,
      icon: 'Rows3',
      type: {
        kind:
          group.kind === 'property' || 'granularity' in group ? 'date' : 'text',
      },
      id: 'dimension/' + String(index),
      label: dimensionName(group, names, labels),
    })),
  ]
}
