import type { ViewQueryLabels } from '@aster/view-query'
import type {
  MetricDimension,
  MetricFilter,
  MetricMeasure,
  MetricQuery,
  MetricSort,
} from '../data/api'
import { joinNames } from '../name'
import { periodLabel } from './captions'
import { dimensionsOf } from './draft'
import type { MetricLabels } from './labels'
import {
  dimensionName,
  measureName,
  projectFields,
  type MetricNames,
} from './names'

export function describeGroup(
  group: MetricDimension,
  names: MetricNames,
  labels: MetricLabels,
) {
  const name = dimensionName(group, names, labels)
  return group.kind !== 'project' && group.granularity !== undefined
    ? joinNames([name, periodLabel(group.granularity, labels)])
    : name
}

type Formula = Extract<MetricMeasure, { operation: 'formula' }>['formula']

function formulaSymbol(operator: Formula['operator']) {
  switch (operator) {
    case 'add':
      return '+'
    case 'subtract':
      return '−'
    case 'multiply':
      return '×'
    case 'divide':
      return '÷'
  }
}

export function describeMeasure(
  measure: MetricMeasure,
  query: MetricQuery,
  names: MetricNames,
  labels: MetricLabels,
  view: ViewQueryLabels,
) {
  if (measure.operation !== 'formula') {
    const name = measureName(measure, names, labels)
    return measure.filter
      ? joinNames([name, describeFilter(measure.filter, names, labels, view)])
      : name
  }
  function operand(item: Formula['left']) {
    if ('value' in item) return item.value
    const ref = query.measures.find((value) => value.id === item.measureId)
    return ref ? measureName(ref, names, labels) : labels.unknown
  }
  const { left, right, operator } = measure.formula
  return [
    labels.operations.formula,
    operand(left),
    formulaSymbol(operator),
    operand(right),
  ].join(' ')
}

export function describeFilter(
  filter: MetricFilter,
  names: MetricNames,
  words: MetricLabels,
  view: ViewQueryLabels,
) {
  const fields = projectFields(names)
  function describe(node: MetricFilter): string {
    if ('all' in node || 'any' in node) {
      const [title, parts] =
        'all' in node
          ? ([view.matchAll, node.all] as const)
          : ([view.matchAny, node.any] as const)
      return title + ' (' + view.joinValues(parts.map(describe)) + ')'
    }
    const field = fields.find((item) => item.id === node.fieldId)
    if (!field) return words.unknown
    const { operator } = node
    if (!('value' in node))
      return [
        field.name,
        view.operator(operator === 'is_empty' ? 'empty' : 'notEmpty'),
      ].join(' ')
    const { value } = node
    const label =
      typeof value === 'boolean'
        ? value
          ? words.yes
          : words.no
        : field.kind === 'select'
          ? (field.options?.find((option) => option.label === value)?.label ??
            words.unknown)
          : ['number', 'percentage', 'text', 'date'].includes(field.kind)
            ? String(value)
            : words.unknown
    return [field.name, view.operator(node.operator), label].join(' ')
  }
  return describe(filter)
}

export function describeOrder(
  sort: MetricSort,
  query: MetricQuery,
  names: MetricNames,
  words: MetricLabels,
  view: ViewQueryLabels,
) {
  const direction =
    sort.direction === 'asc' ? view.order.ascending : view.order.descending
  if ('measureId' in sort) {
    const measure = query.measures.find((item) => item.id === sort.measureId)
    return measure
      ? joinNames([measureName(measure, names, words), direction.number])
      : words.unknown
  }
  const dimension = dimensionsOf(query).at(sort.dimension)
  if (!dimension) return words.unknown
  const order =
    dimension.kind === 'property' || 'granularity' in dimension
      ? direction.date
      : direction.text
  return joinNames([dimensionName(dimension, names, words), order])
}
