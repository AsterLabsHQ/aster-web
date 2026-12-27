import type {
  Granularity,
  MetricDimension,
  MetricDisplay,
  MetricMeasure,
} from '../data/api'
import type { MetricLabels } from './labels'

export function kindLabel(
  type: MetricDisplay['type'],
  { kinds }: MetricLabels,
) {
  switch (type) {
    case 'bar':
      return kinds.bar
    case 'horizontal_bar':
      return kinds.horizontal_bar
    case 'line':
      return kinds.line
    case 'area':
      return kinds.area
    case 'donut':
      return kinds.donut
    case 'indicator':
      return kinds.indicator
    case 'table':
      return kinds.table
    case 'pivot':
      return kinds.pivot
    case 'funnel':
      return kinds.funnel
  }
}

export function periodLabel(period: Granularity, { periods }: MetricLabels) {
  switch (period) {
    case 'day':
      return periods.day
    case 'week':
      return periods.week
    case 'month':
      return periods.month
    case 'quarter':
      return periods.quarter
  }
}

export function operationLabel(
  operation: MetricMeasure['operation'],
  { operations }: MetricLabels,
) {
  switch (operation) {
    case 'count':
      return operations.count
    case 'sum':
      return operations.sum
    case 'avg':
      return operations.avg
    case 'min':
      return operations.min
    case 'max':
      return operations.max
    case 'formula':
      return operations.formula
  }
}

type Property = Extract<MetricDimension, { kind: 'property' }>['property']
export function propertyLabel(
  property: Property,
  { properties }: MetricLabels,
) {
  switch (property) {
    case 'created_at':
      return properties.created_at
    case 'updated_at':
      return properties.updated_at
    case 'start_date':
      return properties.start_date
    case 'due_date':
      return properties.due_date
  }
}
