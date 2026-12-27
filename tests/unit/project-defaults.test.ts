import { connectDefinition } from '@aster/transport/definition'
import { expect, it, vi } from 'vitest'
import type {
  Definition,
  Field,
  FieldBinding,
  ItemType,
} from '../../domains/project-settings/src/api'
import {
  changeDefault,
  defaultsOf,
  editDefaults,
  linesOf,
  type Changes,
} from '../../domains/project-settings/src/defaults/edit'
import type { DefaultInput } from '../../domains/project-settings/src/defaults/values'
import { putField } from '../../domains/project-settings/src/fields/edit'
import {
  fieldOf,
  valuesOf,
} from '../../domains/project-settings/src/fields/form'
import { issueText } from '../../domains/project-settings/src/publish/texts'

const options = [
  { id: 'small', label: 'Small' },
  { id: 'large', label: 'Large' },
]
const field = (kind: Field['kind']): Field => ({
  id: kind,
  key: kind,
  name: kind,
  kind,
  ...((kind === 'select' || kind === 'multi_select') && { options }),
})
const story: ItemType = {
  id: 'story',
  key: 'story',
  name: 'Story',
  roleIds: [],
  workflowIds: [],
  fieldBindings: [],
}

function draft(fields: readonly Field[], bindings: readonly FieldBinding[]) {
  const type = { ...story, fieldBindings: bindings }
  const definition: Definition = {
    fields,
    types: [type],
    workflows: [],
    forms: [],
    roles: [],
    relations: [],
  }
  function line(id: string, changes: Changes = []) {
    const found = linesOf(definition, type, changes).find(
      (one) => one.field.id === id,
    )
    if (!found) throw new Error('Missing field ' + id)
    return found
  }
  function enter(
    id: string,
    input: DefaultInput | undefined,
    changes: Changes = [],
  ) {
    return changeDefault(changes, line(id, changes), input)
  }
  return { type, definition, line, enter }
}

const dates = { startDate: '2024-02-29', endDate: '2024-03-02' }

it('saves each editable kind, reads it again and removes just the default', () => {
  const examples: readonly [Field['kind'], DefaultInput, unknown][] = [
    ['text', '  Check  ', '  Check  '],
    ['rich_text', '# Why\r\n\t**Now**', '# Why\r\n\t**Now**'],
    ['url', 'https://example.org/a%20b', 'https://example.org/a%20b'],
    ['number', '0', 0],
    ['percentage', '12.5', 12.5],
    ['select', 'large', 'large'],
    ['multi_select', ['large', 'small'], ['large', 'small']],
    ['tags', ['A, B', 'QA', 'qa'], ['A, B', 'QA', 'qa']],
    ['boolean', false, false],
    ['date', '2024-02-29', '2024-02-29'],
    ['date_range', dates, dates],
  ]
  for (const [kind, input, defaultValue] of examples) {
    const binding = { fieldId: kind, required: true }
    const initial = draft([field(kind)], [binding])
    const save = editDefaults(initial.type, initial.enter(kind, input))
    const next = save(initial.definition)
    expect(next?.types[0]?.fieldBindings).toStrictEqual([
      { ...binding, defaultValue },
    ])
    const saved = draft([field(kind)], [{ ...binding, defaultValue }])
    expect(defaultsOf(saved.type)).toEqual([{ fieldId: kind, defaultValue }])
    expect(saved.line(kind)).toMatchObject({
      input,
      present: true,
      problem: undefined,
    })
    const clear = editDefaults(saved.type, saved.enter(kind, undefined))
    expect(clear(saved.definition)).toStrictEqual(initial.definition)
  }
})

it('lists only bound, supported fields in binding order, even on a retired type', () => {
  const kinds: Field['kind'][] = [
    'member',
    'text',
    'multi_member',
    'compound',
    'formula',
    'boolean',
    'attachment',
  ]
  const { type, definition } = draft(
    [field('url'), ...kinds.map(field).reverse()],
    kinds.map((fieldId) => ({ fieldId })),
  )
  const lines = linesOf(definition, { ...type, disabled: true }, [])
  expect(lines.map((line) => line.field.id)).toEqual(['text', 'boolean'])
  expect(defaultsOf(type)).toEqual([])
})

// Both the message in the form and the decision to send use these limits.
function check(kind: Field['kind'], input: DefaultInput, accepted: boolean) {
  const { line, enter, type, definition } = draft(
    [field(kind)],
    [{ fieldId: kind }],
  )
  const changes = enter(kind, input)
  expect(line(kind, changes).problem === undefined, kind).toBe(accepted)
  expect(editDefaults(type, changes)(definition) !== undefined, kind).toBe(
    accepted,
  )
}

it('counts JSON bytes for text and UTF-8 source bytes for Markdown', () => {
  const text = '"'.repeat(32767)
  check('text', text, true)
  check('text', text + 'x', false)
  check('text', 'a\0b', false)
  check('text', '\ud800', false)
  const rich = '😀'.repeat(8192)
  check('rich_text', rich, true)
  check('rich_text', rich + 'x', false)
  check('rich_text', 'a\u0085b', false)
})

it('checks plain decimals and inclusive percentage limits before rounding', () => {
  for (const value of ['-3.5', '-0.00', '100.50', '0.' + '0'.repeat(1022)])
    check('number', value, true)
  for (const value of [
    '0x10',
    '1.',
    'NaN',
    'Infinity',
    '1e2',
    '0.' + '0'.repeat(1023),
  ])
    check('number', value, false)
  for (const value of ['0', '100', '100.00']) check('percentage', value, true)
  for (const value of ['-0.1', '101', '100.00000000000000001'])
    check('percentage', value, false)
  check('number', '9007199254740993', false)
  check('percentage', '99.999999999999999999', false)
  const { line, enter } = draft([field('number')], [{ fieldId: 'number' }])
  expect(line('number', enter('number', '1.25e-12')).problem).toBe(
    'defaultNumber',
  )
  expect(line('number', enter('number', '1.00000000000000001')).problem).toBe(
    'defaultPrecision',
  )
})

it('opens and saves exact decimals even when JSON uses an exponent', () => {
  for (const [text, value] of [
    ['0.00000000000125', 1.25e-12],
    ['1000000000000000000000', 1e21],
  ] as const) {
    const { line } = draft(
      [field('number')],
      [{ fieldId: 'number', defaultValue: value }],
    )
    expect(line('number')).toMatchObject({ input: text, problem: undefined })
    check('number', text, true)
  }
})

it('checks HTTP links like the work item form', () => {
  check('url', 'http://example.org:8080/path?q=a#b', true)
  for (const value of [
    '/path',
    'ftp://example.org',
    'https://',
    'https://user@example.org',
    'https://example.org/a b',
    'https://example.org\\more',
  ])
    check('url', value, false)
})

it('checks real calendar days and requires a complete range in order', () => {
  for (const day of ['2023-02-29', '2024-2-01', '0000-01-01'])
    check('date', day, false)
  check('date_range', { ...dates, endDate: dates.startDate }, true)
  for (const endDate of ['', '2024-02-28', '2024-02-30'])
    check('date_range', { ...dates, endDate }, false)
  check('date_range', dates.startDate, false)
  check('date', dates, false)
})

it('counts distinct tag labels by code point and allows spaces inside a label', () => {
  const longest = '😀'.repeat(64)
  const tags = Array.from({ length: 49 }, (_, index) => 'tag ' + String(index))
  check('tags', [...tags, longest], true)
  check('tags', [...tags, longest, 'one more'], false)
  for (const tag of [
    '',
    ' tag',
    'tag\u00a0',
    'a\tb',
    'a\0b',
    '\ud800',
    longest + 'a',
    'tag 0',
  ])
    check('tags', [...tags, tag], false)
})

it('checks option IDs, cardinality and the shape of each choice', () => {
  check('select', 'Large', false)
  check('select', ['small'], false)
  check('multi_select', 'small', false)
  check('multi_select', ['small', 'small'], false)
  const ids = Array.from({ length: 101 }, (_, i) => String(i))
  const many = {
    ...field('multi_select'),
    options: ids.map((id) => ({ id, label: id })),
  }
  const { type, definition, enter } = draft([many], [{ fieldId: many.id }])
  const save = (input: readonly string[]) =>
    editDefaults(type, enter(many.id, input))(definition)
  expect(
    save(ids.slice(0, 100))?.types[0]?.fieldBindings[0]?.defaultValue,
  ).toEqual(ids.slice(0, 100))
  expect(save(ids)).toBeUndefined()
})

it('checks blank defaults against the newest required flag without requiring a default', () => {
  const cases: readonly [Field['kind'], DefaultInput][] = [
    ['text', '   '],
    ['rich_text', '\t\n'],
    ['tags', []],
    ['multi_select', []],
  ]
  for (const [kind, input] of cases) {
    const fields = [field(kind)]
    const { definition, type, enter } = draft(fields, [{ fieldId: kind }])
    const save = editDefaults(type, enter(kind, input))
    expect(save(definition)?.types[0]?.fieldBindings[0]?.defaultValue).toEqual(
      input,
    )
    const latest = draft(fields, [{ fieldId: kind, required: true }])
    expect(save(latest.definition)).toBeUndefined()
    expect(editDefaults(type, [])(latest.definition)).toEqual(latest.definition)
  }
})

it('allows only enabled leaves, including after another person disables a parent', () => {
  const choices = [
    { id: 'size', label: 'Size' },
    { id: 'large', label: 'Large', parentId: 'size' },
    { id: 'small', label: 'Small', disabled: true, parentId: 'size' },
  ]
  for (const kind of ['select', 'multi_select'] as const) {
    const size = { ...field(kind), options: choices }
    const { type, definition, enter } = draft([size], [{ fieldId: kind }])
    const choose = (id: string) =>
      editDefaults(type, enter(kind, kind === 'select' ? id : [id]))
    expect(choose('size')(definition)).toBeUndefined()
    expect(choose('small')(definition)).toBeUndefined()
    const large = choose('large')
    expect(large(definition)?.types[0]?.fieldBindings[0]?.defaultValue).toEqual(
      kind === 'select' ? 'large' : ['large'],
    )
    const latest = {
      ...size,
      options: choices.map((one) =>
        one.id === 'size' ? { ...one, disabled: true } : one,
      ),
    }
    expect(large({ ...definition, fields: [latest] })).toBeUndefined()
    const newId = () => 'unused'
    const rename = { ...valuesOf(definition, size, newId), name: 'New name' }
    expect(fieldOf(rename, latest, newId).options).toEqual(latest.options)
  }
})

it('keeps an unreadable value visible and blocks unrelated changes until it is cleared', () => {
  const examples: readonly [Field['kind'], unknown][] = [
    ['text', null],
    ['number', '0'],
    ['boolean', 'false'],
    ['tags', [1]],
    ['multi_select', ['small', 'removed']],
    ['date_range', { ...dates, extra: true }],
    ['compound', [{}]],
  ]
  for (const [kind, defaultValue] of examples) {
    const { line, enter, type, definition } = draft(
      [field(kind), field('url')],
      [{ fieldId: kind, defaultValue }, { fieldId: 'url' }],
    )
    const changes = enter('url', 'https://example.org')
    expect(line(kind, changes).present).toBe(true)
    expect(line(kind, changes).problem).toBeDefined()
    expect(editDefaults(type, changes)(definition)).toBeUndefined()
    const clear = editDefaults(type, enter(kind, undefined, changes))
    expect(clear(definition)?.types[0]?.fieldBindings).toStrictEqual([
      { fieldId: kind },
      { fieldId: 'url', defaultValue: 'https://example.org' },
    ])
  }
})

it('keeps a removed option in the draft and asks for a replacement before publication', () => {
  const size = field('select')
  const { type, definition, enter } = draft(
    [size],
    [{ fieldId: size.id, defaultValue: 'large' }],
  )
  const smaller = putField(
    definition,
    { ...size, options: options.slice(0, 1) },
    [type.id],
  )
  const current = smaller.types[0]
  if (!current) throw new Error('Missing story')
  expect(current.fieldBindings).toEqual(type.fieldBindings)
  expect(linesOf(smaller, current, [])[0]?.problem).toBe('defaultOption')
  expect(editDefaults(type, [])(smaller)).toBeUndefined()
  expect(
    issueText((...[key]) => key, { code: 'invalid_project_field_default' }),
  ).toBe('issueDefault')
  const replace = editDefaults(type, enter(size.id, 'small'))
  expect(replace(smaller)?.types[0]?.fieldBindings).toEqual([
    { fieldId: size.id, defaultValue: 'small' },
  ])
  const gone = putField(definition, { ...size, options: options.slice(1) }, [
    type.id,
  ])
  expect(replace(gone)).toBeUndefined()
})

it('retains compound rows unchanged and lets a person clear the whole default', () => {
  const rows = [{ caption: 'Example', count: 0, checked: false }]
  const binding = { fieldId: 'compound', required: true, defaultValue: rows }
  const { type, definition, enter, line } = draft(
    [field('compound'), field('boolean')],
    [binding, { fieldId: 'boolean' }],
  )
  expect(defaultsOf(type)).toEqual([
    { fieldId: 'compound', defaultValue: rows },
  ])
  expect(line('compound').editor.clearOnly).toBe(true)
  const replacement = enter('compound', { rows: [{ caption: 'Changed' }] })
  expect(editDefaults(type, replacement)(definition)).toBeUndefined()
  const changes = enter('boolean', false)
  expect(
    editDefaults(type, changes)(definition)?.types[0]?.fieldBindings[0]
      ?.defaultValue,
  ).toBe(rows)
  const clear = editDefaults(type, enter('compound', undefined, changes))
  expect(clear(definition)?.types[0]?.fieldBindings).toStrictEqual([
    { fieldId: 'compound', required: true },
    { fieldId: 'boolean', defaultValue: false },
  ])
})

it('merges two edits by field and keeps the newest binding keys, order and other types', () => {
  const fields = [field('text'), field('boolean'), field('number')]
  const { type, enter, definition } = draft(fields, [
    { fieldId: 'text', defaultValue: 'Before' },
    { fieldId: 'boolean', defaultValue: true },
  ])
  const other = editDefaults(type, enter('boolean', false))(definition)
    ?.types[0]
  if (!other) throw new Error('First save failed')
  const latest = {
    fieldId: 'text',
    required: true,
    readRoleIds: ['owner'],
    writeGroupIds: ['reviewers'],
    extra: { keep: true },
  }
  const newest = {
    ...type,
    name: 'Renamed',
    fieldBindings: [
      { fieldId: 'number', defaultValue: 0 },
      ...other.fieldBindings.filter(({ fieldId }) => fieldId === 'boolean'),
      latest,
    ],
  }
  const task = { ...story, id: 'task' }
  const now = { ...definition, types: [task, newest] }
  const save = editDefaults(type, enter('text', 'After'))
  expect(save(now)?.types).toStrictEqual([
    task,
    {
      ...newest,
      fieldBindings: [
        { fieldId: 'number', defaultValue: 0 },
        { fieldId: 'boolean', defaultValue: false },
        { ...latest, defaultValue: 'After' },
      ],
    },
  ])
  const reverted = enter('text', 'Before', enter('text', 'After'))
  expect(editDefaults(type, reverted)(now)).toEqual(now)
  const removed = {
    ...definition,
    types: [{ ...story, fieldBindings: [{ fieldId: 'boolean' }] }],
  }
  expect(save(removed)).toEqual(removed)
  expect(save({ ...definition, types: [] })).toBeUndefined()
})

it('opens a draft with an unexpected default so the person can repair it', async () => {
  const binding = {
    fieldId: 'number',
    defaultValue: { unexpected: true },
    note: 'keep',
  }
  const option = {
    id: 'low',
    label: 'Low',
    color: 'green' as const,
    disabled: true,
    parentId: 'risk',
  }
  const risk = { ...field('select'), options: [option] }
  const { definition } = draft([field('number'), risk], [binding])
  const payload = {
    revision: 1,
    baseProjectRevision: 2,
    configuration: definition,
  }
  vi.stubGlobal('fetch', () => Promise.resolve(Response.json(payload)))
  try {
    const api = connectDefinition(() => 'csrf')
    const read = await api.readDraft('apollo', new AbortController().signal)
    expect(read.configuration.types[0]?.fieldBindings).toStrictEqual([binding])
    expect(read.configuration.fields[1]?.options).toStrictEqual([option])
  } finally {
    vi.unstubAllGlobals()
  }
})
