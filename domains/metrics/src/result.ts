import type { MetricSeries } from '@aster/ui'
import type {
  DrilldownInput,
  MetricBucket,
  MetricChart,
  MetricDisplay,
  MetricResult,
} from './data/api'
import { compareDecimals, plotDecimal } from './decimals'
import { dimensionsOf } from './editor/draft'
import type { MetricLabels } from './editor/labels'
import {
  bucketName,
  measureName,
  viewerBucketName,
  type MetricNames,
} from './editor/names'

type Group = { key: string | null; label: string }
type Row = { groups: Group[]; values: Map<string, string | null> }
type Cell = { keys: (string | null)[]; measureId: string; text: string }
type Category = { name: string; cells: Map<string, Cell> }
export type BucketSelection = { name: string; input: DrilldownInput }

export function bucketKeys(bucket: MetricBucket, grouped: boolean) {
  return bucket.keys ?? (grouped || bucket.key !== null ? [bucket.key] : [])
}

function ordered(rows: Row[], { sort, topN }: MetricDisplay) {
  if (sort)
    rows.sort((a, b) => {
      if ('dimension' in sort) {
        const left = a.groups.at(sort.dimension)?.label ?? ''
        const right = b.groups.at(sort.dimension)?.label ?? ''
        return sort.direction === 'asc'
          ? left.localeCompare(right)
          : right.localeCompare(left)
      }
      const left = a.values.get(sort.measureId)
      const right = b.values.get(sort.measureId)
      if (left == null || right == null)
        return left == null ? (right == null ? 0 : 1) : -1
      const value = compareDecimals(left, right)
      return sort.direction === 'asc' ? value : -value
    })
  return rows.slice(0, topN)
}

type Captions = {
  measure: (position: number) => string
  join: (parts: string[]) => string
}

export function projectResult(
  chart: MetricChart,
  display: MetricDisplay,
  result: MetricResult,
  names: MetricNames,
  labels: MetricLabels,
  captions: Captions,
) {
  const { query, source } = chart
  const local =
    !source || ('projectId' in source && source.projectId === names.projectId)
  const catalog = local ? names : { ...names, types: [] }
  const dimensions = query ? dimensionsOf(query) : []
  const first = result.buckets[0]
  const size =
    [dimensions.length, first?.keys?.length, display.dimensions?.length].find(
      (length) => length !== undefined && length > 0,
    ) ??
    (result.buckets.some((bucket) => bucket.key !== null) ||
    (!query &&
      ['bar', 'horizontal_bar', 'line', 'area', 'donut', 'funnel'].includes(
        display.type,
      ))
      ? 1
      : 0)
  const axes =
    display.dimensions !== undefined && display.dimensions.length > 0
      ? display.dimensions
      : Array.from({ length: size }, (_, i) => i)
  const ids =
    display.measureIds !== undefined && display.measureIds.length > 0
      ? display.measureIds
      : (query?.measures.map((item) => item.id) ??
        Object.keys(first?.values ?? {}))
  const measures = ids.map((id, index) => {
    const measure = query?.measures.find((item) => item.id === id)
    const name = measure
      ? measureName(measure, catalog, labels)
      : ids.length > 1
        ? captions.measure(index + 1)
        : chart.name
    return { id, name }
  })
  const rows = result.buckets.map((bucket): Row => {
    const groups = bucketKeys(bucket, size > 0).map((key, i) => {
      const axis = dimensions.at(i)
      const label = axis
        ? bucketName(axis, key, catalog, labels)
        : viewerBucketName(key, catalog, labels)
      return { key, label }
    })
    return { groups, values: new Map(Object.entries(bucket.values)) }
  })
  const split =
    axes.length === 2 &&
    ['bar', 'horizontal_bar', 'line', 'area'].includes(display.type)
  const categories: Category[] = []
  const grouped = new Map<string | null, Category>()
  const columns = new Map<string, string>()
  for (const row of ordered(rows, display)) {
    const groups = axes.map(
      (axis) => row.groups.at(axis) ?? { key: null, label: labels.none },
    )
    const [primary, secondary] = groups
    let category = split && primary ? grouped.get(primary.key) : undefined
    if (!category) {
      const name =
        split && primary
          ? primary.label
          : groups.length
            ? captions.join(groups.map((group) => group.label))
            : labels.total
      category = { name, cells: new Map() }
      categories.push(category)
      if (split && primary) grouped.set(primary.key, category)
    }

    // Drilldown takes the complete tuple in query order, even for a reordered display.
    const keys = row.groups.map((group) => group.key)
    for (const measure of measures) {
      const id = JSON.stringify(
        split && secondary ? [measure.id, secondary.key] : [measure.id],
      )
      if (!columns.has(id)) {
        const name =
          split && secondary
            ? measures.length === 1
              ? secondary.label
              : captions.join([secondary.label, measure.name])
            : measure.name
        columns.set(id, name)
      }
      const text = row.values.get(measure.id)
      if (text != null)
        category.cells.set(id, { keys, measureId: measure.id, text })
    }
  }
  const series = Array.from(columns, ([id, name]): MetricSeries => {
    const exact = categories.map(
      (category) => category.cells.get(id)?.text ?? null,
    )
    return { id, name, exact, values: exact.map(plotDecimal) }
  })
  function selection(row: number, index: number): BucketSelection | undefined {
    if (row < 0 || index < 0) return
    const category = categories.at(row)
    const column = series.at(index)
    if (!category || !column) return
    const cell = category.cells.get(column.id)
    if (!cell) return
    const { keys, measureId } = cell
    const { boardRevision, chartRevision, sourceRevision } = result
    return {
      name: captions.join([chart.name, category.name, column.name]),
      input: { keys, measureId, boardRevision, chartRevision, sourceRevision },
    }
  }
  return {
    categories: categories.map((category) => category.name),
    series,
    selection,
  }
}
