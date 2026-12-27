import { parseCalendarDate } from '@aster/ui'
import type { Granularity, MetricDimension, MetricMeasure } from '../data/api'
import { operationLabel, propertyLabel } from './captions'
import type { MetricLabels } from './labels'

type Named = { readonly id: string; readonly name: string }
export type MetricField = Named & {
  readonly kind: string
  readonly options?: readonly {
    readonly id: string
    readonly label: string
    readonly disabled?: boolean
  }[]
}
export type MetricNames = {
  readonly projectId: string
  readonly projectName: string
  readonly types: readonly (Named & {
    readonly fields: readonly MetricField[]
    readonly workflow?: { readonly statuses: readonly Named[] }
  })[]
  readonly members: readonly Named[]
}

// The filter compares displayed labels. Two types can use one option ID
// for different labels, so the picker needs a distinct local key for each.
function combinedChoices(first: MetricField, next: MetricField) {
  const options = [...(first.options ?? [])]
  const labels = new Set(options.map((option) => option.label))
  const ids = new Set(options.map((option) => option.id))
  for (const item of next.options ?? []) {
    if (labels.has(item.label)) continue
    const id = ids.has(item.id) ? 'option/' + String(options.length) : item.id
    ids.add(id)
    labels.add(item.label)
    options.push({ ...item, id })
  }
  return { ...first, options }
}

// A direct project chart can use a field across types only if its kind agrees.
export function projectFields(names: MetricNames) {
  const fields = new Map<string, MetricField | undefined>()
  for (const type of names.types) {
    for (const field of type.fields) {
      const same = fields.get(field.id)
      if (!fields.has(field.id)) fields.set(field.id, field)
      else if (!same || same.kind !== field.kind)
        fields.set(field.id, undefined)
      else if (field.kind === 'select')
        fields.set(field.id, combinedChoices(same, field))
    }
  }
  return [...fields.values()].filter((field) => field !== undefined)
}

function fieldOf(id: string, names: MetricNames) {
  for (const type of names.types) {
    const field = type.fields.find((item) => item.id === id)
    if (field) return field
  }
  return undefined
}

export function isDateDimension(
  dimension: MetricDimension,
  names: MetricNames,
) {
  return (
    dimension.kind === 'property' ||
    (dimension.kind === 'column' &&
      (dimension.granularity !== undefined ||
        fieldOf(dimension.columnId, names)?.kind === 'date'))
  )
}

export function dimensionName(
  dimension: MetricDimension,
  names: MetricNames,
  labels: MetricLabels,
) {
  if (dimension.kind === 'project') return labels.project
  if (dimension.kind === 'property')
    return propertyLabel(dimension.property, labels)
  const id = dimension.columnId
  const field = fieldOf(id, names)
  if (field) return field.name
  if (id === 'status') return labels.status
  if (id === 'type') return labels.type
  if (id === 'assignee' || id === 'memberId') return labels.assignee
  return labels.unknown
}

export function measureName(
  measure: MetricMeasure,
  names: MetricNames,
  labels: MetricLabels,
) {
  const operation = operationLabel(measure.operation, labels)
  return 'columnId' in measure
    ? labels.of(
        operation,
        fieldOf(measure.columnId, names)?.name ?? labels.unknown,
      )
    : operation
}

export type BucketLabels = Pick<
  MetricLabels,
  'none' | 'total' | 'unknown' | 'weekOf' | 'quarterOf' | 'yes' | 'no'
>

export function isViewerDate(key: string, labels: BucketLabels) {
  return /^\d{4}-\d{2}-\d{2}$/.test(key) && dateName(key, 'day', labels) === key
}

// A viewer may receive keys without a query. Different meanings must not be
// disambiguated by their position in the catalog.
export function viewerBucketName(
  key: string | null,
  names: MetricNames,
  labels: BucketLabels,
): string {
  if (key === null || key === '') return labels.none
  const matches = new Set<string>()
  if (key === names.projectId) matches.add(names.projectName)
  if (key === 'true' || key === 'false')
    matches.add(key === 'true' ? labels.yes : labels.no)
  if (isViewerDate(key, labels)) matches.add(key)
  for (const person of names.members) {
    if (person.id === key) matches.add(person.name)
  }
  for (const type of names.types) {
    if (type.id === key) matches.add(type.name)
    for (const status of type.workflow?.statuses ?? []) {
      if (status.id === key) matches.add(status.name)
    }
    for (const field of type.fields) {
      for (const option of field.options ?? []) {
        if (option.id === key || option.label === key) matches.add(option.label)
      }
    }
  }
  return matches.size === 1
    ? ([...matches][0] ?? labels.unknown)
    : labels.unknown
}

function dateName(
  key: string,
  period: Granularity | undefined,
  labels: BucketLabels,
) {
  try {
    const date = parseCalendarDate(key)
    switch (period) {
      case 'quarter':
        return labels.quarterOf(key.slice(0, 4), Math.ceil(date.month / 3))
      case 'month':
        return key.slice(0, 7)
      case 'week':
        return labels.weekOf(key)
      case 'day':
      case undefined:
        return key
    }
  } catch {
    return labels.unknown
  }
}

export function bucketName(
  dimension: MetricDimension | undefined,
  key: string | null,
  names: MetricNames,
  labels: BucketLabels,
): string {
  if (!dimension) return labels.total
  if (key === null || key === '') return labels.none
  if (dimension.kind === 'project')
    return key === names.projectId ? names.projectName : labels.unknown
  if (dimension.kind === 'property')
    return dateName(key, dimension.granularity, labels)
  const id = dimension.columnId
  const field = fieldOf(id, names)
  if (field?.kind === 'date')
    return dateName(key, dimension.granularity, labels)
  if (field?.kind === 'boolean')
    return key === 'true'
      ? labels.yes
      : key === 'false'
        ? labels.no
        : labels.unknown
  if (field?.kind === 'select') {
    const matches = new Set<string>()
    for (const type of names.types) {
      const group = type.fields.find((item) => item.id === id)
      for (const option of group?.options ?? []) {
        if (option.label === key) return option.label
        if (option.id === key) matches.add(option.label)
      }
    }
    return matches.size === 1
      ? ([...matches][0] ?? labels.unknown)
      : labels.unknown
  }
  if (field?.kind === 'member' || id === 'assignee' || id === 'memberId')
    return (
      names.members.find((member) => member.id === key)?.name ?? labels.unknown
    )
  if (id === 'type')
    return names.types.find((type) => type.id === key)?.name ?? labels.unknown
  if (id === 'status') {
    for (const type of names.types) {
      const status = type.workflow?.statuses.find((value) => value.id === key)
      if (status) return status.name
    }
  }
  return labels.unknown
}
