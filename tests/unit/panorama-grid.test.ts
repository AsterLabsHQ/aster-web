import { describe, expect, it } from 'vitest'
import type {
  Column,
  PanoramaItem,
  SourceType,
} from '../../domains/panoramas/src/data/api'
import { decimal, operators } from '../../domains/panoramas/src/comparisons'
import {
  columnsFor,
  mappedValue,
  projected,
} from '../../domains/panoramas/src/views/columns'
import {
  checkPart,
  keyOf,
  layoutOf,
  partOf,
  placeFrom,
  windowOf,
} from '../../domains/panoramas/src/views/pages'
import {
  arranged,
  available,
  initial,
  predicate,
  requestFor,
  ruleFor,
  toggleSort,
  usesDefaults,
  type Available,
} from '../../domains/panoramas/src/views/query'
import { chosenRows } from '../../domains/panoramas/src/views/selection'

const number: Available = {
  id: 'effort',
  name: 'Effort',
  operationsKind: 'number',
}
const state: Available = {
  id: 'state',
  name: 'State',
  operationsKind: 'select',
}
const readOnly: Column = { id: 'lead', name: 'Lead' }
const fields = available([number, state, readOnly])

describe('cross-project questions', () => {
  it('uses saved bindings unless an explicit operation replaces them', () => {
    expect(usesDefaults(initial)).toBe(true)
    expect(requestFor(initial, fields)).toEqual({})
    const search = { ...initial, text: 'release plan' }
    expect(usesDefaults(search)).toBe(true)
    expect(requestFor(search, fields)).toEqual({ search: 'release plan' })
    expect(requestFor({ ...initial, skip: true }, fields)).toEqual({
      skipViewDefaults: true,
    })
    const sort = toggleSort('effort', arranged('effort', 'asc'))
    const query = { ...search, sort, group: 'state' }
    expect(usesDefaults(query)).toBe(false)
    expect(requestFor(query, fields)).toEqual({
      search: 'release plan',
      sortColumnId: 'effort',
      sortDirection: 'desc',
      groupColumnId: 'state',
    })
  })

  it('compares option names and exact numbers and never sends editor identifiers', () => {
    const names = { ...ruleFor('editor-1', state), text: 'In review' }
    const effort = { ...ruleFor('editor-2', number), text: '12.50' }
    expect(
      requestFor({ ...initial, rules: [names, effort], match: 'any' }, fields),
    ).toEqual({
      filter: {
        any: [
          { fieldId: 'state', operator: 'eq', value: 'In review' },
          { fieldId: 'effort', operator: 'eq', value: 12.5 },
        ],
      },
    })
    expect(predicate({ ...effort, operator: 'is_empty' })).toEqual({
      fieldId: 'effort',
      operator: 'is_empty',
    })
    expect(
      predicate({ ...names, kind: 'boolean', text: 'false' }),
    ).toMatchObject({ value: false })
    expect(operators('select')).toEqual(['eq', 'ne', 'is_empty', 'is_set'])
    expect(operators('date')).toContain('lte')
    expect(decimal('9007199254740993')).toBeUndefined()
    expect(decimal('-.1250')).toBe(-0.125)
  })

  it('keeps invalid or no longer supported choices visible without querying a broader list', () => {
    expect(fields).toEqual([number, state])
    const sort = toggleSort('lead')
    expect(requestFor({ ...initial, sort }, fields)).toBe('panoGridUnavailable')
    expect(requestFor({ ...initial, group: 'lead' }, fields)).toBe(
      'panoGridUnavailable',
    )
    const rule = ruleFor('one', number)
    expect(requestFor({ ...initial, rules: [rule] }, fields)).toBe(
      'panoGridIncomplete',
    )
    expect(
      requestFor(
        { ...initial, rules: [{ ...rule, text: '1.00000000000000001' }] },
        fields,
      ),
    ).toBe('panoGridIncomplete')
    expect(
      requestFor({ ...initial, rules: [rule] }, [
        { ...number, operationsKind: 'text' },
      ]),
    ).toBe('panoGridUnavailable')
    expect(requestFor({ ...initial, text: 'a'.repeat(201) }, fields)).toBe(
      'panoGridLong',
    )
  })
})

function row(id: string, project = 'design'): PanoramaItem {
  return {
    project: { id: project, name: 'Design', spaceId: 'home' },
    spaceName: 'Studio',
    typeName: 'Task',
    record: {
      id,
      typeId: 'task',
      title: 'Draw',
      values: { lead: 'member-id', state: 'state-id', effort: 1.5 },
    },
  }
}

const view: Parameters<typeof columnsFor>[1]['view'] = {
  id: 'release',
  name: 'Release',
  visibility: 'private',
  spaceId: 'design',
  revision: 'current',
  canEdit: false,
  canDelete: false,
  canManageAccess: false,
}

describe('cross-project results', () => {
  it('sizes columns by kind and keeps a manual size when grouping moves a column', () => {
    const options: Parameters<typeof columnsFor>[1] = {
      view: {
        ...view,
        columns: [
          number,
          state,
          readOnly,
          { id: 'start', name: 'Start', operationsKind: 'date' },
          { id: 'done', name: 'Done', operationsKind: 'boolean' },
          { id: 'notes', name: 'Notes', operationsKind: 'text' },
          { id: 'progress', name: 'Progress', operationsKind: 'percentage' },
        ],
      },
      group: undefined,
      sort: undefined,
      widths: new Map(),
      onSort: () => undefined,
      onOpen: () => undefined,
    }
    const columns = columnsFor(() => '', options)
    expect(columns.map(({ id, width }) => [id, width])).toEqual([
      ['title', 340],
      ['type', 148],
      ['project', 220],
      ['status', 124],
      ['mapped:effort', 124],
      ['mapped:state', 108],
      ['mapped:lead', 220],
      ['mapped:start', 140],
      ['mapped:done', 96],
      ['mapped:notes', 220],
      ['mapped:progress', 124],
    ])
    const grouped = columnsFor(() => '', {
      ...options,
      group: number.id,
      widths: new Map([
        ['mapped:effort', 192],
        ['title', 400],
      ]),
    })
    expect(grouped.at(0)).toMatchObject({
      width: 400,
      minWidth: 180,
      maxWidth: 560,
    })
    expect(grouped.at(2)).toMatchObject({
      id: 'mapped:effort',
      width: 192,
      minWidth: 96,
      maxWidth: 560,
    })
  })

  it('tracks changes of row order independently of the page count and loaded cells', () => {
    const items = [row('one'), row('two')]
    const page = partOf({ viewRevision: 'current', items })
    const before = layoutOf([page])
    const empty = layoutOf([{ ...page, items: undefined }], before)
    expect(empty.revision).toBe(before.revision)
    const same = partOf({ viewRevision: 'current', items })
    expect(layoutOf([same], empty).revision).toBe(before.revision)
    const reordered = partOf({
      viewRevision: 'current',
      items: items.toReversed(),
    })
    expect(layoutOf([reordered], before).revision).not.toBe(before.revision)
  })

  it('shows display values even when the raw values are IDs or rounded numbers', () => {
    const data = projected({
      ...row('one'),
      displayValues: { state: 'Planned', effort: '1.50000000000000001' },
    })
    expect(mappedValue(state, data)).toBe('Planned')
    expect(mappedValue(number, data)).toBe('1.50000000000000001')
    expect(mappedValue(readOnly, data)).toBeNull()
    expect(mappedValue(state, projected(row('one')))).toBeNull()
    expect(mappedValue({ id: 'absent', name: 'Absent' }, data)).toBeUndefined()
  })

  it('reads mapped text only when its source, type and field are known', () => {
    const type: SourceType = {
      id: 'task',
      name: 'Task',
      isTask: true,
      fields: [{ id: 'owner', name: 'Owner', kind: 'text' }],
    }
    const column = {
      ...readOnly,
      mappings: [{ projectId: 'design', typeId: 'task', fieldId: 'owner' }],
    }
    const item = row('one')
    const data = projected(
      { ...item, record: { ...item.record, values: { lead: 'Design team' } } },
      type,
    )
    expect(mappedValue(column, data)).toBe('Design team')
    expect(
      mappedValue(column, projected(row('one', 'engineering'), type)),
    ).toBeNull()
  })

  it('reports exact ranges after eviction without changing row identities', () => {
    const parts = Array.from({ length: 13 }, (_, index) =>
      partOf(
        {
          viewRevision: 'current',
          items: [row(String(index)), row(String(index), 'engineering')],
        },
        String(index),
      ),
    )
    const end = windowOf(parts, { start: 24, end: 26 })
    expect(end.ids).toHaveLength(26)
    expect(end.ids.at(24)).not.toBe(end.ids.at(25))
    expect([...end.drop]).toEqual([parts.at(0)])
    const evicted = parts.map((part) =>
      end.drop.has(part) ? { ...part, items: undefined } : part,
    )
    expect(windowOf(evicted, { start: 2, end: 4 }).missing).toEqual([])
    const back = windowOf(evicted, { start: 1, end: 3 })
    expect(back.missing).toEqual(evicted.slice(0, 1))
    expect(back.rows.get(1)).toBeUndefined()
    expect(back.rows.get(2)?.record.id).toBe('1')
    expect(back.ids).toEqual(end.ids)
  })

  it('rejects mixed revisions and shifted rows when reading a dropped page again', () => {
    const page = partOf({ viewRevision: 'a', items: [row('first')] })
    const changed = partOf({ viewRevision: 'b', items: [row('second')] })
    expect(windowOf([page, changed], { start: 0, end: 2 }).refusal).toBe(
      'cursor',
    )
    expect(checkPart(page, changed)).toBe('cursor')
    expect(
      checkPart(page, partOf({ viewRevision: 'a', items: [row('other')] })),
    ).toBe('cursor')
    expect(checkPart(page, page)).toBeUndefined()
    expect(checkPart(page, partOf('forbidden'))).toBe('forbidden')
  })
})

it('a selection names the places of loaded items, also from pages no longer in memory', () => {
  const places = ['a/1', 'a"2', 'b'].map((recordId) => ({
    projectId: 'apollo',
    recordId,
  }))
  const ids = places.map(keyOf)
  const [first = '', second = '', third = ''] = ids
  expect(ids.map(placeFrom)).toEqual(places)
  expect(placeFrom('{}')).toBeUndefined()
  expect(placeFrom('["apollo"]')).toBeUndefined()
  expect(
    chosenRows(ids, { mode: 'some', ids: new Set([third, first, 'gone']) }),
  ).toEqual([first, third])
  expect(chosenRows(ids, { mode: 'all', except: new Set([second]) })).toEqual([
    first,
    third,
  ])
})

it('a status keeps every named color', () => {
  const [status] = columnsFor(() => '', {
    view,
    group: undefined,
    sort: undefined,
    widths: new Map(),
    onSort: () => undefined,
    onOpen: () => undefined,
  }).filter(({ id }) => id === 'status')
  const shown = status?.cell(
    projected({ ...row('open'), statusName: 'Open', statusColor: 'pink' }),
  )
  expect(shown).toMatchObject({ options: [{ label: 'Open', hue: 'pink' }] })
})
