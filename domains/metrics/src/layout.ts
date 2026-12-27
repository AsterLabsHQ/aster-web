import type { MetricChart, ChartInput } from './data/api'

type Layout = { version: 1; wide: boolean; position: number }
export type Tile = { chart: MetricChart; layout: Layout }

export function readLayout(raw: MetricChart['layout'], index: number): Layout {
  if (
    raw &&
    Object.keys(raw).length === 3 &&
    raw.version === 1 &&
    typeof raw.wide === 'boolean' &&
    typeof raw.position === 'number' &&
    Number.isFinite(raw.position)
  )
    return { version: 1, wide: raw.wide, position: raw.position }
  return { version: 1, wide: false, position: index }
}
export function tiles(charts: readonly MetricChart[]): Tile[] {
  return charts
    .map((chart, i) => ({ chart, layout: readLayout(chart.layout, i) }))
    .sort((a, b) => a.layout.position - b.layout.position)
}

function beyond(value: number, direction: number) {
  return value + direction * Math.max(1, Math.abs(value) * Number.EPSILON)
}
export function nextPosition(rows: readonly Tile[]) {
  const last = rows.at(-1)?.layout.position ?? -1
  const next = beyond(last, 1)
  return Number.isFinite(next) ? next : last
}

// Only the moving card needs a write. Its neighbours can have a layout we cannot edit.
export function placement(
  rows: readonly Tile[],
  index: number,
  action: 'width' | 'up' | 'down',
): Layout | undefined {
  if (index < 0) return
  const item = rows.at(index)
  if (!item) return
  const { layout } = item
  if (action === 'width') return { ...layout, wide: !layout.wide }
  const step = action === 'up' ? -1 : 1
  // Equal positions and adjacent floating-point numbers have no gap.
  // Move across that group without rewriting another person's card.
  for (let at = index + step; at >= 0; at += step) {
    const near = rows.at(at)?.layout.position
    if (near === undefined) return
    const far = at + step < 0 ? undefined : rows.at(at + step)?.layout.position
    if (near === far) continue
    const position = far === undefined ? beyond(near, step) : near / 2 + far / 2
    if (Number.isFinite(position) && position !== near && position !== far)
      return { ...layout, position }
  }
}

export function reposition(
  chart: MetricChart,
  layout: Layout,
): ChartInput | undefined {
  const { name, source, query, display, updateMode } = chart
  if (!source || !query || !display) return
  return { name, source, query, display, updateMode, layout }
}

// A new revision can change placement while the dialog edits only the query.
export function withLayout(
  input: ChartInput,
  base: MetricChart | undefined,
  position: number,
) {
  const { name, source, query, display, updateMode } = input
  const layout = base ? base.layout : { version: 1, wide: false, position }
  return {
    name,
    source,
    query,
    display,
    ...(updateMode && { updateMode }),
    ...(layout && { layout }),
  }
}
