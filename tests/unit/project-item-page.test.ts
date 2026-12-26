import { expect, it } from 'vitest'
import type {
  Definition,
  Field,
  Form,
  ItemType,
} from '../../domains/project-settings/src/api'
import {
  itemPageSlot,
  putForm,
} from '../../domains/project-settings/src/forms/edit'
import {
  fieldLine,
  formOf,
  headingsIn,
  newGroup,
  newTab,
  problemOf,
  valuesOf,
  type PageLine,
  type PageValues,
} from '../../domains/project-settings/src/item-page/form'

const field = (id: string, kind: Field['kind'] = 'text'): Field => ({
  id,
  key: id,
  name: id,
  kind,
})
const type = (id: string, ids: string[]): ItemType => ({
  id,
  key: id,
  name: id,
  fieldBindings: ids.map((fieldId) => ({ fieldId })),
  roleIds: [],
  workflowIds: [],
})
const story = {
  ...type('story', ['goal', 'cost', 'sum']),
  detailFormId: 'page',
}
const bug = type('bug', ['goal', 'sum'])
// The app does not know the look of a tab and of a group, so it has to survive.
const views = { id: 'links', name: 'Links', groups: [], relatedViews: [{}] }
const money = {
  id: 'a',
  name: 'Money',
  fieldIds: ['cost', 'sum'],
  look: 'bold',
}
const plan = {
  id: 'plan',
  name: 'Plan',
  look: 'wide',
  groups: [money, { id: 'b', name: 'Why', fieldIds: ['goal'] }],
}
const page: Form = {
  id: 'page',
  key: 'page',
  name: 'Page',
  typeId: 'story',
  context: 'detail',
  fields: [
    { fieldId: 'goal' },
    { fieldId: 'cost', required: true },
    { fieldId: 'sum' },
  ],
  detailLayout: {
    tabs: [views, plan],
  },
}
const definition: Definition = {
  relations: [],
  fields: [field('goal'), field('cost', 'number'), field('sum', 'formula')],
  workflows: [],
  roles: [],
  types: [story, bug],
  forms: [page],
}
let count = 0
const newId = () => 'new-' + String((count += 1))
const build = (values: PageValues, of: ItemType = story) =>
  formOf(values, definition, of, 'Details', newId)
const { lines } = valuesOf(definition, story)
const lineOf = (id: string): PageLine => {
  const found = lines.find((line) => line.id === id)
  if (!found) throw new Error(id)
  return found
}
const named = (kind: 'tab' | 'group', name: string) => ({
  ...(kind === 'tab' ? newTab(name) : newGroup(name)),
  name,
})
const goal = lineOf('field/goal')
const problem = (changed: readonly PageLine[]) =>
  problemOf(definition, story, { own: true, lines: changed })

it('changes nothing when somebody only opens and saves the page', () => {
  for (const one of definition.types)
    expect(
      putForm(
        definition,
        one.id,
        itemPageSlot,
        build(valuesOf(definition, one), one),
      ),
    ).toEqual(definition)
  expect(lines.map(({ id }) => id)).toEqual([
    'tab/links',
    'tab/plan',
    'group/plan/a',
    'field/cost',
    'field/sum',
    'group/plan/b',
    'field/goal',
  ])
  expect(problem(lines)).toBeUndefined()
})

it('starts with every field, also those that the server computes', () => {
  const values = valuesOf(definition, bug)
  expect(values.lines.map(({ id }) => id)).toEqual(['field/goal', 'field/sum'])
  const form = build({ ...values, own: true }, bug)
  expect(form).toMatchObject({
    typeId: 'bug',
    context: 'detail',
    fields: [{ fieldId: 'goal' }, { fieldId: 'sum' }],
  })
  // Without a heading there is nothing to arrange.
  expect(form).not.toHaveProperty('detailLayout')
})

it('moves a field, and a group with all that follows it', () => {
  const moved = [
    lineOf('tab/plan'),
    lineOf('group/plan/b'),
    goal,
    lineOf('field/cost'),
    named('tab', 'More'),
    lineOf('group/plan/a'),
    lineOf('field/sum'),
  ]
  expect(build({ own: true, lines: moved })?.detailLayout?.tabs).toEqual([
    {
      id: 'plan',
      name: 'Plan',
      look: 'wide',
      groups: [{ id: 'b', name: 'Why', fieldIds: ['goal', 'cost'] }],
    },
    {
      id: 'More',
      name: 'More',
      groups: [{ id: 'a', name: 'Money', look: 'bold', fieldIds: ['sum'] }],
    },
  ])
})

it('puts a tab around groups that have none, and tells groups apart', () => {
  const twice = [named('group', 'Why'), goal]
  const other = [named('group', 'Why'), lineOf('field/cost')]
  const tabs = build({ own: true, lines: [...twice, ...other] })?.detailLayout
    ?.tabs
  expect(tabs).toHaveLength(1)
  expect(tabs?.[0]).toMatchObject({ name: 'Details' })
  const ids = tabs?.[0]?.groups.map(({ id }) => id)
  expect(new Set(ids).size).toBe(2)
})

it('counts the tab around leading groups even after a move', () => {
  const tabs = Array.from({ length: 12 }, (_, index) => [
    named('tab', 'Tab ' + String(index)),
    named('group', 'Group ' + String(index)),
    fieldLine({ id: String(index), need: 'optional' }),
  ]).flat()
  expect(problem(tabs)).toBeUndefined()
  const first = [named('group', 'Why'), goal]
  const full = [...first, ...tabs.slice(3)]
  expect(headingsIn(full).tabs).toBe(12)
  expect(problem(full)).toBeUndefined()
  expect(build({ own: true, lines: full })?.detailLayout?.tabs).toHaveLength(12)
  expect(problem([...first, ...tabs])).toEqual({
    kind: 'excess',
    line: tabs.at(-3),
  })
})

it('counts groups per tab and checks them again when two tabs become one', () => {
  const groups = Array.from({ length: 24 }, (_, index) => [
    named('group', 'Group ' + String(index)),
    fieldLine({ id: String(index), need: 'optional' }),
  ]).flat()
  const last = named('group', 'Why')
  const two = [...groups, named('tab', 'More'), last, goal]
  expect(problem(groups)).toBeUndefined()
  expect(headingsIn(groups).groups).toBe(24)
  expect(problem(two)).toBeUndefined()
  expect(headingsIn(two).groups).toBe(1)
  expect(problem([...groups, last, goal])).toEqual({
    kind: 'excess',
    line: last,
  })
})

it('says what the server would refuse', () => {
  const group = named('group', 'Why')
  const kindOf = (changed: readonly PageLine[]) => problem(changed)?.kind
  expect(kindOf([goal, group, lineOf('field/cost')])).toBe('loose')
  expect(kindOf([named('tab', 'Plan'), goal])).toBe('loose')
  expect(kindOf([group])).toBe('empty')
  expect(kindOf([named('tab', 'Plan'), named('tab', 'More')])).toBe('empty')
  expect(kindOf([newGroup('x'), goal])).toBe('unnamed')
  expect(kindOf([named('group', 'x'.repeat(121)), goal])).toBe('long')
  expect(kindOf([lineOf('tab/links'), group, goal])).toBeUndefined()
  const broken = fieldLine({
    id: 'cost',
    need: 'condition',
    condition: { fieldId: 'gone', equals: true },
  })
  expect(problem([broken])).toEqual({ kind: 'condition', line: broken })
  expect(
    problemOf(definition, story, { own: false, lines: [group] }),
  ).toBeUndefined()
})

it('leaves no empty group behind when a field left the type', () => {
  const now: Definition = { ...definition, types: [type('story', ['goal'])] }
  const next = putForm(now, 'story', itemPageSlot, page)
  expect(next.forms[0]?.fields).toEqual([{ fieldId: 'goal' }])
  expect(next.forms[0]?.detailLayout?.tabs).toMatchObject([
    { id: 'links' },
    { id: 'plan', groups: [{ id: 'b', fieldIds: ['goal'] }] },
  ])
})
