import type { ViewQuery } from '@aster/view-query'
import type {
  ChartInput,
  MetricChart,
  MetricDimension,
  MetricQuery,
} from '../data/api'
import { nameIssue } from '../name'
import {
  dimensionId,
  dimensionsFor,
  fits,
  kinds,
  numericFields,
  openOrder,
  orderInput,
  periodOf,
  supportedFields,
  type Kind,
  type Measure,
} from './choices'
import { filterInput } from './filter'
import { projectFields, type MetricNames } from './names'
import { openFilter } from './read-filter'

export type MetricDraft = {
  name: string
  measures: Measure[]
  dimensions: MetricDimension[]
  kind: Kind
  view: ViewQuery
  top: string
  showValues: boolean
}

export function newChart(): MetricDraft {
  return {
    name: '',
    measures: [{ id: 'm1', operation: 'count' }],
    dimensions: [
      { kind: 'property', property: 'created_at', granularity: 'month' },
    ],
    kind: 'bar',
    view: {
      text: '',
      filter: { match: 'all', items: [] },
      sort: [],
      group: [],
    },
    top: '',
    showValues: false,
  }
}

export function dimensionsOf(query: MetricQuery) {
  return query.dimensions ?? (query.dimension ? [query.dimension] : [])
}

function compatible(query: MetricQuery) {
  return (
    (query.object ?? 'work_item') === 'work_item' &&
    query.includeDirectSubtasks !== true &&
    !query.teamIds &&
    !query.dateRange &&
    !query.actualDateRange
  )
}

export function openChart(
  chart: MetricChart,
  names: MetricNames,
): MetricDraft | undefined {
  const { source, query, display } = chart
  if (
    !chart.available ||
    source?.kind !== 'project' ||
    source.projectId !== names.projectId ||
    chart.updateMode !== 'live' ||
    !query ||
    !compatible(query) ||
    !display ||
    display.pivot
  )
    return
  const fields = supportedFields(projectFields(names))
  const allowed = dimensionsFor(fields)
  const dimensions = dimensionsOf(query)
  if (
    dimensions.length > 2 ||
    dimensions.some((group) => {
      const choice = allowed.find(
        (item) => dimensionId(item) === dimensionId(group),
      )
      return !choice || ('granularity' in group && !('granularity' in choice))
    })
  )
    return
  const measures = query.measures.filter((item) => item.operation !== 'formula')
  if (
    measures.length !== query.measures.length ||
    measures.some(
      (item) =>
        item.filter !== undefined ||
        ('columnId' in item &&
          !numericFields(fields).some((field) => field.id === item.columnId)),
    )
  )
    return
  const ids = display.measureIds ?? []
  const mapping = display.dimensions ?? []
  if (
    (ids.length > 0 &&
      (ids.length !== measures.length ||
        ids.some((id, i) => id !== measures.at(i)?.id))) ||
    (mapping.length > 0 &&
      (mapping.length !== dimensions.length ||
        mapping.some((id, i) => id !== i)))
  )
    return
  const kind = kinds.find((item) => item === display.type)
  if (!kind || !fits(kind, dimensions.length, measures.length)) return
  const filter = openFilter(query.filter, fields)
  const sort = openOrder(display.sort)
  if (
    !filter ||
    typeof filterInput(filter, fields) === 'string' ||
    sort.some((row) => !orderInput(row, measures, dimensions))
  )
    return
  return {
    name: chart.name,
    measures,
    dimensions,
    kind,
    view: { text: query.search ?? '', filter, sort, group: [] },
    top: display.topN === undefined ? '' : String(display.topN),
    showValues: display.showValues ?? false,
  }
}

export function changeGroups(
  draft: MetricDraft,
  dimensions: MetricDimension[],
  measures: Measure[],
): MetricDraft {
  const kind = fits(draft.kind, dimensions.length, measures.length)
    ? draft.kind
    : dimensions.length
      ? 'bar'
      : measures.length === 1
        ? 'indicator'
        : 'table'
  return {
    ...draft,
    dimensions,
    measures,
    kind,
    top: dimensions.length ? draft.top : '',
    view: {
      ...draft.view,
      sort: draft.view.sort.filter(
        (row) => orderInput(row, measures, dimensions) !== undefined,
      ),
    },
  }
}

function groupKey(group: MetricDimension) {
  return (
    dimensionId(group) + '/' + (group.kind === 'project' ? '' : periodOf(group))
  )
}

export function chartIssues(draft: MetricDraft, names: MetricNames) {
  const { dimensions, measures, name, top, view } = draft
  const fields = supportedFields(projectFields(names))
  const filter = filterInput(view.filter, fields)
  const valid = dimensionsFor(fields).map(dimensionId)
  const numbers = numericFields(fields)
  return {
    name: nameIssue(name),
    repeated: new Set(dimensions.map(groupKey)).size !== dimensions.length,
    top:
      top !== '' &&
      (!/^[1-9]\d{0,2}$/.test(top) ||
        Number(top) > 200 ||
        dimensions.length === 0),
    filter: typeof filter === 'string' ? filter : undefined,
    search: Array.from(view.text).length > 200,
    sort:
      view.sort.length > 1 ||
      view.sort.some((row) => !orderInput(row, measures, dimensions)),
    changed:
      dimensions.some((group) => !valid.includes(dimensionId(group))) ||
      measures.some(
        (item) =>
          'columnId' in item &&
          !numbers.some((field) => field.id === item.columnId),
      ),
  }
}

export function chartInput(
  draft: MetricDraft,
  names: MetricNames,
  original?: MetricChart,
): ChartInput | undefined {
  const { name, measures, dimensions, view, top, kind, showValues } = draft
  if (
    Object.values(chartIssues(draft, names)).some(Boolean) ||
    !fits(kind, dimensions.length, measures.length) ||
    dimensions.length > 2 ||
    !measures.length ||
    measures.length > 8
  )
    return
  const filter = filterInput(view.filter, supportedFields(projectFields(names)))
  if (typeof filter === 'string') return
  const sort = view.sort[0] && orderInput(view.sort[0], measures, dimensions)
  const single =
    original?.query?.dimension && dimensions.length === 1
      ? dimensions[0]
      : undefined
  return {
    name: name.trim(),
    source: { kind: 'project', projectId: names.projectId },
    updateMode: 'live',
    query: {
      object: 'work_item',
      measures,
      ...(single
        ? { dimension: single }
        : dimensions.length
          ? { dimensions }
          : {}),
      ...(view.text && { search: view.text }),
      ...(filter && { filter }),
    },
    display: {
      type: kind,
      showValues,
      ...(top && { topN: Number(top) }),
      ...(sort && { sort }),
    },
    ...(original?.layout && { layout: original.layout }),
  }
}
