import { describe, expect, it, vi } from 'vitest'
import { copyCells } from '../../packages/grid/src/clipboard'
import {
  parseClipboard,
  planPaste,
  resolvePeople,
  type ClipboardInput,
} from '../../packages/grid/src/paste'
import { extendRange, type RangeSource } from '../../packages/grid/src/range'
import type {
  GridColumn,
  GridColumnEdit,
  GridPerson,
} from '../../packages/grid/src/types'

function input(raw: ClipboardInput) {
  const doc = parseClipboard(raw)
  if (!doc) throw Error('Missing clipboard data')
  return doc
}

function texts(raw: ClipboardInput) {
  return input(raw).rows.map((row) => row.map((cell) => cell.text))
}

function json(columns: string[], row: unknown[]) {
  return JSON.stringify({ version: 1, columns, rows: [row] })
}

describe('clipboard parsing', () => {
  it('reads escaped quotes, embedded tabs and line breaks, and one final Excel line break', () => {
    expect(
      texts({ text: '"A\tB"\t"C\r\nD"\r\n"say ""hello"""\t\r\n' }),
    ).toEqual([
      ['A\tB', 'C\r\nD'],
      ['say "hello"', ''],
    ])
    expect(texts({ text: '\tB\n\nC\rD\t' })).toEqual([
      ['', 'B'],
      [''],
      ['C'],
      ['D', ''],
    ])
    expect(texts({ text: '' })).toEqual([['']])
    expect(texts({ text: 'a\n\n' })).toEqual([['a'], ['']])
  })
  it('keeps a leading quote literal unless a closing quote ends the field', () => {
    expect(texts({ text: '"Foo" is broken' })).toEqual([['"Foo" is broken']])
    expect(texts({ text: '"abc' })).toEqual([['"abc']])
    expect(texts({ text: 'a\t"b" c\td' })).toEqual([['a', '"b" c', 'd']])
    expect(texts({ text: '"a""b"c\r\n"quoted"\t"unfinished' })).toEqual([
      ['"a""b"c'],
      ['quoted', '"unfinished'],
    ])
  })
  it('uses a typed document before text and only reads HTML without either', () => {
    const html =
      '<table><tr><th>Name</th><th>Value</th></tr><tr><td><b>A &amp; B</b><br>&lt;tag&gt;&#x21;</td><td><img src="x"><script>bad()</script>1&#39;2</td></tr></table>'
    expect(texts({ html })).toEqual([
      ['Name', 'Value'],
      ['A & B\n<tag>!', "1'2"],
    ])
    expect(texts({ text: '', html })).toEqual([['']])
    expect(
      texts({ json: json(['text'], [{ text: 'A' }]), text: 'B', html }),
    ).toEqual([['A']])
    expect(parseClipboard({ html: '<b>No cells</b>' })).toBeUndefined()
    expect(
      parseClipboard({
        html: '<table><tr><td colspan="2">A</td></tr></table>',
      }),
    ).toBeUndefined()
    for (const attr of ['rowspan="0"', 'colspan=" 2"', 'colspan="02"']) {
      expect(
        parseClipboard({
          html: '<table><tr><td ' + attr + '>A</td></tr></table>',
        }),
      ).toBeUndefined()
    }
    expect(parseClipboard({})).toBeUndefined()
  })
  it('refuses malformed or oversized Aster data as a whole', () => {
    const cell = { text: 'X' }
    const valid = { version: 1, columns: ['text'], rows: [[cell]] }
    for (const bad of [
      'invalid',
      'null',
      '{}',
      JSON.stringify({ ...valid, version: 2 }),
      JSON.stringify({ ...valid, extra: 1 }),
      JSON.stringify({ ...valid, rows: [] }),
      JSON.stringify({
        ...valid,
        rows: Array.from({ length: 501 }, () => [cell]),
      }),
      json([], []),
      json(['text'], [cell, cell]),
      json(['unknown'], [cell]),
      json(['text'], [{ value: 'X' }]),
      json(['text'], [{ text: 1 }]),
      json(['text'], [{ ...cell, extra: 1 }]),
      json(['options-single'], [cell]),
      json(['options-multiple'], [{ ...cell, value: ['x', 5] }]),
      json(
        ['person-single'],
        [{ ...cell, value: { memberId: 'id', name: 'X', src: 'url' } }],
      ),
      json(['person-multiple'], [{ ...cell, value: [{ memberId: 'id' }] }]),
      json(['dateRange'], [{ ...cell, value: { start: { day: 1 } } }]),
    ]) {
      expect(parseClipboard({ json: bad, text: 'X' })).toBeUndefined()
    }
  })
})

const text: GridColumnEdit<number> = { kind: 'text', value: () => '' }
function column(id: string, edit?: GridColumnEdit<number>): GridColumn<number> {
  return {
    id,
    edit,
    header: id,
    width: 120,
    minWidth: 80,
    maxWidth: 200,
    cell: () => ({ kind: 'text', text: id }),
  }
}
const fields = ['a', 'b', 'c', 'd'].map((id) => column(id, text))
function grid(
  columns: GridColumn<number>[] = fields,
  hole?: number,
): RangeSource<number> {
  return {
    columns,
    rowCount: 800,
    getRow(row) {
      if (row === hole) return
      const id = String(row)
      return row === 1
        ? {
            kind: 'group',
            id,
            label: 'Group',
            count: 1,
            countLabel: 'One',
            collapsed: false,
          }
        : {
            kind: 'item',
            row,
            id,
            depth: 0,
            expanded: false,
            expandable: false,
          }
    },
  }
}
const anchor = { row: 0, column: 1 }
const matches: Awaited<ReturnType<typeof resolvePeople>> = new Map()
describe('placement', () => {
  it('tiles across item rows from the top left, whichever cell is active', () => {
    const source = grid()
    const active = { row: 4, column: 4 }
    const range = extendRange(source, active, anchor)
    const plan = planPaste(
      source,
      active,
      range,
      input({ text: 'a\tb\nc\td' }),
      undefined,
    )
    expect(plan).toMatchObject({
      top: 0,
      left: 1,
      bottom: 4,
      right: 4,
      outside: 0,
    })
    expect(plan?.proposals(matches)).toEqual(
      [0, 2, 3, 4].flatMap((rowIndex, i) =>
        (i % 2 ? ['c', 'd', 'c', 'd'] : ['a', 'b', 'a', 'b']).map(
          (value, j) => ({ rowIndex, columnIndex: j + 1, value }),
        ),
      ),
    )
    const one = planPaste(
      source,
      active,
      range,
      input({ text: 'Z' }),
      undefined,
    )
    expect(one?.proposals(matches).map((p) => p.value)).toEqual(
      Array.from({ length: 16 }, () => 'Z'),
    )
  })
  it('places one block if either dimension does not divide the range', () => {
    const source = grid()
    for (const target of [
      { row: 3, column: 4 },
      { row: 4, column: 3 },
    ]) {
      const range = extendRange(source, anchor, target)
      expect(
        planPaste(
          source,
          anchor,
          range,
          input({ text: '1\t2\n3\t4' }),
          undefined,
        ),
      ).toMatchObject({ top: 0, left: 1, bottom: 2, right: 2, outside: 0 })
    }
  })
  it('counts cells past a missing row, the last row and the last column once', () => {
    const doc = input({ text: '1\t2\n3\t4\n5\t6' })
    for (const [row, source] of [
      [0, grid(fields, 2)],
      [799, grid()],
    ] as const) {
      const plan = planPaste(
        source,
        { row, column: 4 },
        undefined,
        doc,
        undefined,
      )
      expect(plan).toMatchObject({ bottom: row, right: 4, outside: 5 })
      expect(plan?.proposals(matches)).toEqual([
        { rowIndex: row, columnIndex: 4, value: '1' },
      ])
    }
  })
  it('counts groups toward the 500 row limit', () => {
    const doc = input({
      text: Array.from({ length: 502 }, () => 'a').join('\n'),
    })
    const plan = planPaste(grid(), anchor, undefined, doc, undefined)
    expect(plan).toMatchObject({ bottom: 499, outside: 3 })
    expect(plan?.proposals(matches)).toHaveLength(499)
  })
})

const choices = [
  { id: 'r', label: 'Red', hue: 'blue' },
  { id: 'g', label: 'Green', hue: 'gray' },
  { id: 'b', label: 'Blue', hue: 'blue' },
] as const
const sam = { memberId: 'm', name: 'Sam' }
const search = () => Promise.resolve([])
const resolve = () => Promise.resolve(new Map<string, GridPerson>())
const dates = { start: { year: 2026, month: 1, day: 2 } }
const all = grid([
  column('a', { ...text, maxLength: 2 }),
  column('b', { kind: 'options', choices, value: () => 'g' }),
  column('c', {
    kind: 'options',
    choices,
    multiple: true,
    value: () => ['r', 'g'],
  }),
  column('d', { kind: 'person', search, resolve, value: () => sam }),
  column('e', {
    kind: 'person',
    search,
    resolve,
    multiple: true,
    value: () => [sam],
  }),
  column('f', { kind: 'dateRange', value: () => dates }),
  column('g'),
])
function convert(raw: ClipboardInput) {
  const plan = planPaste(all, anchor, undefined, input(raw), {
    parse: (value) => (value === 'Jan 2' ? dates : undefined),
  })
  if (!plan) throw Error('Missing plan')
  return plan
}

describe('conversions', () => {
  it('starts one lookup per directory and isolates its results and failures', async () => {
    const lee = { memberId: 'lee', name: 'Lee' }
    const otherSam = { memberId: 'other', name: 'Sam' }
    const first = vi.fn(() =>
      Promise.resolve(
        new Map([
          ['Sam', sam],
          ['Lee', lee],
        ]),
      ),
    )
    const second = vi.fn(() => Promise.resolve(new Map([['Sam', otherSam]])))
    const failed = vi.fn(() => Promise.reject(new Error('Unavailable')))
    const person = { kind: 'person', search, value: () => null } as const
    const source = grid([
      column('a', { ...person, resolve: first }),
      column('b', { ...person, resolve: second }),
      column('c', {
        ...person,
        resolve: first,
        multiple: true,
        value: () => [],
      }),
      column('d', { ...person, resolve: failed }),
    ])
    const plan = planPaste(
      source,
      anchor,
      undefined,
      input({ text: 'Sam\tSam\tLee, Sam\tSam' }),
      undefined,
    )
    if (!plan) throw Error('Missing plan')
    const { signal } = new AbortController()
    const pending = resolvePeople(plan.resolvers, signal)
    expect(first).toHaveBeenCalledExactlyOnceWith(['Sam', 'Lee'], signal)
    expect(second).toHaveBeenCalledExactlyOnceWith(['Sam'], signal)
    expect(failed).toHaveBeenCalledExactlyOnceWith(['Sam'], signal)
    expect(plan.proposals(await pending).map((p) => p.value)).toEqual([
      sam,
      otherSam,
      [lee, sam],
      undefined,
    ])
  })
  it('keeps text intact for validation, matches labels and collects exact names once', () => {
    const plan = convert({
      text: '"A\r\nB\nC\rD"\t rED \tred， blue、GREEN\tSam\tSam, Lee\tJan 2\tX',
    })
    expect(plan.resolvers.size).toBe(1)
    expect(plan.resolvers.get(resolve)).toEqual(new Set(['Sam', 'Lee']))
    const lee = { memberId: 'l', name: 'Lee' }
    const people = new Map([
      ['Sam', sam],
      ['Lee', lee],
    ])
    const values = plan.proposals(new Map([[resolve, people]]))
    expect(values.map((p) => p.value)).toEqual([
      'A B C D',
      'r',
      ['r', 'b', 'g'],
      sam,
      [sam, lee],
      dates,
      undefined,
    ])
  })
  it('rejects an unknown label or person for the whole cell and leaves invalid dates invalid', () => {
    const plan = convert({
      text: 'X\tUnknown\tBlue,unknown\tsam\tSam，Lee\tJan',
    })
    const people = new Map([['Sam', sam]])
    expect(
      plan.proposals(new Map([[resolve, people]])).map((p) => p.value),
    ).toEqual(['X', undefined, undefined, undefined, undefined, undefined])
  })
  it('clears empty cells without requesting people', () => {
    const plan = convert({ text: '\t\t\t\t\t' })
    expect(plan.resolvers.size).toBe(0)
    expect(plan.proposals(matches).map((p) => p.value)).toEqual([
      '',
      null,
      [],
      null,
      [],
      {},
    ])
  })
  it('round trips typed values and uses text when there is no edit descriptor', () => {
    const copied = copyCells(
      all,
      anchor,
      extendRange(all, anchor, { row: 0, column: 7 }),
    )
    if (!copied) throw Error('Missing copy')
    const plan = convert(copied)
    expect(plan.resolvers.size).toBe(0)
    expect(plan.proposals(matches).map((p) => p.value)).toEqual([
      '',
      'g',
      ['r', 'g'],
      sam,
      [sam],
      dates,
      undefined,
    ])
  })
  it('normalizes all line breaks in typed text without using the display label', () => {
    const raw = json(['text'], [{ text: 'Shown', value: 'A\r\nB\nC\rD' }])
    expect(convert({ json: raw }).proposals(matches).at(0)?.value).toBe(
      'A B C D',
    )
  })
  it('prefers a known id, uses the label for an unknown id and converts mismatched kinds as text', () => {
    const raw = json(
      ['person-single', 'options-single', 'options-multiple'],
      [
        { text: 'Sam', value: sam },
        { text: 'Blue', value: 'g' },
        { text: 'Other, Red', value: ['b', 'missing'] },
      ],
    )
    expect(
      convert({ json: raw })
        .proposals(matches)
        .map((p) => p.value),
    ).toEqual(['Sam', 'g', ['b', 'r']])
  })
})
