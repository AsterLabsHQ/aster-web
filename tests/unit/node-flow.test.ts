import { expect, it } from 'vitest'
import {
  layout,
  tracks,
  type FlowEdge,
  type Slot,
} from '../../packages/node-flow/src/layout'

function bends(pairs: [number, number][], left = 6, right = left) {
  return tracks(
    pairs.map(([from, to]) => ({
      from,
      to,
      edge: { from: String(from), to: String(to) },
    })),
    left,
    right,
  )
}

it('centers straight, disjoint and shared bends', () => {
  expect(
    bends([
      [0, 1],
      [0, 3],
      [2, 3],
      [3, 4],
      [5, 5],
    ]),
  ).toEqual([0, 0, 0, 0, 0])
  expect(
    bends([
      [0, 1],
      [1, 2],
    ]),
  ).toEqual([0, 0])
  expect(
    bends(
      [
        [0, 1],
        [1, 2],
      ],
      4,
      3,
    ),
  ).toEqual([1, -1])
})

it('routes the first descending branch right and the first ascending one left', () => {
  expect(
    bends([
      [0, 3],
      [1, 4],
      [2, 5],
    ]),
  ).toEqual([1, 0, -1])
  expect(
    bends([
      [3, 0],
      [4, 1],
      [5, 2],
    ]),
  ).toEqual([-1, 0, 1])
  expect(
    bends([
      [1, 4],
      [0, 3],
      [0, 2],
    ]),
  ).toEqual([-1, 1, 1])
  expect(
    bends([
      [0, 5],
      [5, 0],
    ]),
  ).toEqual([-1, 1])
})

it('uses at most five tracks in a dense gap', () => {
  const pairs = Array.from({ length: 7 }, (_, i): [number, number] => [
    i,
    i + 7,
  ])
  expect(bends(pairs, 14)).toEqual([2, 1, 0, -1, -2, 2, 1])
})

function diagram(ids: string, pairs: string[]) {
  return layout(
    Array.from(ids, (id) => ({ id })),
    pairs.map((pair) => ({ from: pair.charAt(0), to: pair.charAt(1) })),
  )
}

it('ranks by the last predecessor, even for a reversed definition', () => {
  const ab = { from: 'a', to: 'b' }
  const bc = { from: 'b', to: 'c' }
  expect(diagram('cba', ['bc', 'ab'])).toEqual([
    { slots: [{ id: 'a' }], lines: [{ from: 0, to: 0, edge: ab }] },
    { slots: [{ id: 'b' }], lines: [{ from: 0, to: 0, edge: bc }] },
    { slots: [{ id: 'c' }], lines: [] },
  ])
})

it('untangles parallel branches and keeps ties in definition order', () => {
  const columns = diagram('abcdef', ['ac', 'ab', 'be', 'cd', 'df', 'ef'])
  expect(columns.map((column) => column.slots)).toEqual([
    [{ id: 'a' }],
    [{ id: 'b' }, { id: 'c' }],
    [{ id: 'e' }, { id: 'd' }],
    [{ id: 'f' }],
  ])
})

it('keeps equivalent tabs in definition order when long edges swap', () => {
  const first = diagram('SABC', ['SA', 'AB', 'AC', 'SB', 'SC'])
  expect(first.at(-1)?.slots).toEqual([{ id: 'B' }, { id: 'C' }])
  expect(diagram('SABC', ['SA', 'AB', 'AC', 'SC', 'SB'])).toEqual(first)
})

it('gives each long edge its own place in each intervening column', () => {
  const edge = { from: 'a', to: 'd' }
  expect(
    diagram('abcd', ['ab', 'bc', 'cd', 'ad']).map((column) => column.slots),
  ).toEqual([
    [{ id: 'a' }],
    [{ id: 'b' }, { edge }],
    [{ id: 'c' }, { edge }],
    [{ id: 'd' }],
  ])
})

it('rejects missing endpoints and cycles', () => {
  expect(() => diagram('ab', ['ac'])).toThrow('FLOW_UNKNOWN_NODE')
  expect(() => diagram('ab', ['ca'])).toThrow('FLOW_UNKNOWN_NODE')
  expect(() => diagram('ab', ['aa'])).toThrow('FLOW_CYCLE')
  expect(() => diagram('abc', ['ab', 'bc', 'cb'])).toThrow('FLOW_CYCLE')
})

function generate(seed: number) {
  let state = seed
  function pick(limit: number) {
    state = (state * 48271) % 2147483647
    return Math.floor((state * limit) / 2147483647)
  }
  const size = seed % 5 === 0 ? 50 : 1 + pick(50)
  const nodes = Array.from({ length: size }, (_, i) => ({
    id: String(i),
    order: pick(10000),
  }))
  const edges: FlowEdge[] = []
  const extra: FlowEdge[] = []
  for (let to = 1; to < size; to++) {
    const parent = pick(to)
    for (let from = 0; from < to; from++) {
      const list = from === parent ? edges : extra
      list.push({ from: String(from), to: String(to) })
    }
  }
  const limit = Math.min(extra.length, 250 - edges.length)
  const count = seed % 5 === 0 ? limit : pick(limit + 1)
  for (let i = 0; i < count; i++)
    edges.push(...extra.splice(pick(extra.length), 1))
  nodes.sort((a, b) => a.order - b.order)
  return { nodes, edges }
}

it.each(Array.from({ length: 100 }, (_, i) => 100003 * (i + 1)))(
  'routes every edge without adding crossings, seed %i',
  (seed) => {
    const { nodes, edges } = generate(seed)
    const columns = layout(nodes, edges)
    expect(layout(nodes, edges)).toEqual(columns)
    const ranks = new Map<string, number>()
    for (let i = 0; i < nodes.length; i++) {
      const parents = edges.filter((edge) => edge.to === String(i))
      ranks.set(
        String(i),
        Math.max(0, ...parents.map((edge) => (ranks.get(edge.from) ?? -1) + 1)),
      )
    }
    const rank = (id: string) => ranks.get(id) ?? -1
    const original = columns.map((_, index): Slot[] => [
      ...nodes
        .filter((node) => rank(node.id) === index)
        .map(({ id }) => ({ id })),
      ...edges
        .filter((edge) => rank(edge.from) < index && rank(edge.to) > index)
        .map((edge) => ({ edge })),
    ])
    const key = (slot: Slot) => ('id' in slot ? slot.id : slot.edge)
    const order = original.map(
      (slots) => new Map(slots.map((slot, row) => [key(slot), row])),
    )
    let actual = 0
    let baseline = 0
    expect(columns.length).toBe(Math.max(...ranks.values()) + 1)
    for (const [index, { slots, lines }] of columns.entries()) {
      expect(slots.length).toBe(original[index]?.length)
      expect(new Set(slots.map(key))).toEqual(
        new Set(original[index]?.map(key)),
      )
      const expected = edges.filter(
        (edge) => rank(edge.from) <= index && rank(edge.to) > index,
      )
      expect(lines.length).toBe(expected.length)
      expect(new Set(lines.map((line) => line.edge))).toEqual(new Set(expected))
      const routes = lines.map(({ from, to, edge }) => {
        const start = rank(edge.from) === index ? edge.from : edge
        const end = rank(edge.to) === index + 1 ? edge.to : edge
        const left = slots[from]
        const right = columns[index + 1]?.slots[to]
        if (!left || !right || key(left) !== start || key(right) !== end)
          throw new Error('Broken route')
        return {
          from,
          to,
          a: order[index]?.get(start) ?? -1,
          b: order[index + 1]?.get(end) ?? -1,
        }
      })
      for (const route of routes)
        for (const other of routes) {
          if (route.from < other.from && route.to > other.to) actual++
          if (route.a < other.a && route.b > other.b) baseline++
        }
    }
    expect(actual).toBeLessThanOrEqual(baseline)
  },
)
