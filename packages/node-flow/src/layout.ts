export type FlowEdge = { readonly from: string; readonly to: string }
export type Slot = { readonly id: string } | { readonly edge: FlowEdge }
type Segment = {
  readonly from: number
  readonly to: number
  readonly edge: FlowEdge
}
export type Column = {
  readonly slots: readonly Slot[]
  readonly lines: readonly Segment[]
}

class Point {
  readonly slot: Slot
  readonly order: number
  readonly after: { end: Point; edge: FlowEdge }[]
  row: number
  #center = 0
  #inputs = 0

  constructor(slot: Slot, row: number, after: Point['after']) {
    this.slot = slot
    this.order = row
    this.row = row
    this.after = after
  }

  place(row: number, forward: boolean) {
    this.row = row
    if (forward) {
      for (const { end } of this.after) {
        end.#center += row
        end.#inputs++
      }
    }
  }

  center(forward: boolean) {
    if (forward) this.#center /= Math.max(1, this.#inputs)
    else {
      let sum = 0
      for (const { end } of this.after) sum += end.row
      this.#center = this.after.length ? sum / this.after.length : this.row
    }
  }

  static compare(a: Point, b: Point) {
    return a.#center - b.#center || a.order - b.order
  }
}

type Bend = {
  index: number
  top: number
  bottom: number
  direction: number
  start: number
  end: number
}

// Reflect upward lines so both sweeps begin with the rightmost bend.
function spread(bends: Bend[], result: Map<number, number>) {
  bends.sort((a, b) => a.direction - b.direction || a.start - b.start)
  const bands: number[][] = []
  let direction = 0
  let far = -Infinity
  let second = -Infinity
  let band: number[] = []
  const sources: Bend[][] = []
  let previous: Bend | undefined
  let source: Bend[] = []
  for (const bend of bends) {
    if (
      previous?.direction !== bend.direction ||
      previous.start !== bend.start
    ) {
      source = []
      sources.push(source)
    }
    source.push(bend)
    previous = bend
  }
  for (const group of sources) {
    // Only the two farthest distinct ends matter. The farthest can be
    // shared with this line, in which case the next one decides.
    if (
      group.some(
        (b) =>
          direction !== b.direction || b.start < (b.end === far ? second : far),
      )
    ) {
      band = []
      bands.push(band)
      far = -Infinity
      second = -Infinity
    }
    for (const bend of group) {
      direction = bend.direction
      band.push(bend.index)
      if (bend.end > far) {
        second = far
        far = bend.end
      } else if (bend.end < far) second = Math.max(second, bend.end)
    }
  }
  const count = Math.min(5, bands.length)
  const radius = Math.floor(count / 2)
  for (const [i, indices] of bands.entries()) {
    const offset = radius - (i % count)
    const track = count % 2 === 0 && offset <= 0 ? offset - 1 : offset
    for (const index of indices) result.set(index, track)
  }
}

export function tracks(
  lines: readonly Segment[],
  leftCount: number,
  rightCount: number,
): readonly number[] {
  const bends: Bend[] = []
  for (const [index, line] of lines.entries()) {
    const from = 2 * line.from - leftCount
    const to = 2 * line.to - rightCount
    if (from === to) continue
    const direction = Math.sign(to - from)
    bends.push({
      index,
      top: Math.min(from, to),
      bottom: Math.max(from, to),
      direction,
      start: direction * from,
      end: direction * to,
    })
  }
  const result = new Map<number, number>()
  let group: Bend[] = []
  let bottom = -Infinity
  for (const bend of bends.sort((a, b) => a.top - b.top)) {
    if (bend.top >= bottom) {
      if (group.length > 1) spread(group, result)
      group = []
    }
    group.push(bend)
    bottom = Math.max(bottom, bend.bottom)
  }
  if (group.length > 1) spread(group, result)
  return lines.map((_, index) => result.get(index) ?? 0)
}

function definitionEdges(
  nodes: readonly { id: string }[],
  edges: readonly FlowEdge[],
) {
  const indices = new Map(nodes.map(({ id }, index) => [id, index]))
  function index(id: string) {
    const result = indices.get(id)
    if (result === undefined) throw new Error('FLOW_UNKNOWN_NODE')
    return result
  }
  return edges.toSorted(
    (a, b) => index(a.from) - index(b.from) || index(a.to) - index(b.to),
  )
}

function layers(nodes: readonly { id: string }[], edges: readonly FlowEdge[]) {
  const parents = new Map<string, string[]>()
  for (const { id } of nodes) {
    if (parents.has(id)) throw new Error('FLOW_DUPLICATE_NODE')
    parents.set(id, [])
  }
  for (const { from, to } of edges) {
    const inputs = parents.get(to)
    if (!inputs || !parents.has(from)) throw new Error('FLOW_UNKNOWN_NODE')
    inputs.push(from)
  }
  const depth = new Map<string, number>()
  function visit(id: string): number {
    const known = depth.get(id)
    if (known === -1) throw new Error('FLOW_CYCLE')
    if (known !== undefined) return known
    depth.set(id, -1)
    let column = 0
    for (const parent of parents.get(id) ?? [])
      column = Math.max(column, visit(parent) + 1)
    depth.set(id, column)
    return column
  }

  const columns: Point[][] = []
  function insert(column: number, slot: Slot, after: Point['after']) {
    while (columns.length <= column) columns.push([])
    const rows = columns.at(column)
    if (!rows) throw new Error('FLOW_MISSING_COLUMN')
    const point = new Point(slot, rows.length, after)
    rows.push(point)
    return point
  }
  const byId = new Map<string, Point>()
  for (const { id } of nodes) byId.set(id, insert(visit(id), { id }, []))
  for (const edge of edges) {
    const start = byId.get(edge.from)
    let end = byId.get(edge.to)
    if (!start || !end) throw new Error('FLOW_UNKNOWN_NODE')
    const first = visit(edge.from)
    const slot = { edge }
    for (let column = visit(edge.to) - 1; column > first; column--) {
      end = insert(column, slot, [{ end, edge }])
    }
    start.after.push({ end, edge })
  }
  return columns
}

class Frequency {
  count = 0
  increment() {
    this.count++
  }
}

// A Fenwick tree counts earlier ends below each row in logarithmic time.
class Ends {
  readonly #tree: Frequency[] = []
  #seen = 0

  constructor(rows: number) {
    for (let i = 0; i <= rows; i++) this.#tree.push(new Frequency())
  }

  below(row: number) {
    let count = this.#seen
    for (let i = row + 1; i > 0; i -= i & -i) count -= this.#tree[i]?.count ?? 0
    return count
  }

  add(row: number) {
    this.#seen++
    for (let i = row + 1; i < this.#tree.length; i += i & -i)
      this.#tree[i]?.increment()
  }
}

function crossings(columns: Point[][]) {
  let count = 0
  for (const [index, rows] of columns.entries()) {
    const next = columns.at(index + 1)
    if (!next) break
    const ends = new Ends(next.length)
    for (const { after } of rows) {
      // Insert siblings together so a shared start never counts as a crossing.
      for (const { end } of after) count += ends.below(end.row)
      for (const { end } of after) ends.add(end.row)
    }
  }
  return count
}

function numberRows(rows: Point[], forward: boolean) {
  let row = 0
  for (const point of rows) point.place(row++, forward)
}

// Sort by the mean row of the neighbors on the side already visited.
// Only the forward sweep needs to pass positions on to the next column.
function orderRows(columns: Point[][]) {
  let score = crossings(columns)
  if (score === 0) return columns
  let best = columns.map((rows) => rows.slice())
  for (const forward of [true, false]) {
    for (const rows of forward ? columns : columns.toReversed()) {
      for (const point of rows) point.center(forward)
      rows.sort((a, b) => Point.compare(a, b))
      numberRows(rows, forward)
    }
    const current = crossings(columns)
    if (current === 0) return columns
    if (current < score) {
      best = columns.map((rows) => rows.slice())
      score = current
    }
  }
  for (const rows of best) numberRows(rows, false)
  return best
}

export function layout(
  nodes: readonly { readonly id: string }[],
  edges: readonly FlowEdge[],
): readonly Column[] {
  const columns = orderRows(layers(nodes, definitionEdges(nodes, edges)))
  return columns.map((rows) => {
    const lines: Segment[] = []
    for (const { row, after } of rows)
      for (const { end, edge } of after)
        lines.push({ from: row, to: end.row, edge })
    return { slots: rows.map((point) => point.slot), lines }
  })
}
