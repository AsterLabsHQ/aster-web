import { expect, it } from 'vitest'
import type {
  Definition,
  Entry,
  Navigation,
} from '../../domains/project-settings/src/api'
import {
  dropEntry,
  entryOf,
  orderEntries,
  putEntry,
  typesWithoutEntry,
} from '../../domains/project-settings/src/navigation/edit'
import { afterSave } from '../../domains/project-settings/src/navigation/use-navigation'
import { groupSelection } from '../../domains/project-settings/src/groups'

const entry = (id: string, typeId = id): Entry => ({
  id,
  typeId,
  name: id,
  hidden: false,
})
const stories = { ...entry('stories', 'story'), defaultViewId: 'main' }
const bugs = entry('bugs', 'bug')

it('keeps the view only while the entry leads to the same type', () => {
  const current = { ...stories, visibleGroupIds: ['team'] }
  const values = {
    name: 'Plan',
    typeId: 'story',
    hidden: true,
    icon: 'board',
  } as const
  const newId = () => 'new'
  const initial = { ...values, groups: groupSelection(current.visibleGroupIds) }
  expect(entryOf(initial, current, newId)).toEqual({ ...current, ...values })
  expect(entryOf({ ...initial, typeId: 'bug' }, current, newId)).toStrictEqual({
    id: 'stories',
    ...values,
    typeId: 'bug',
    visibleGroupIds: ['team'],
  })
  expect(
    entryOf({ ...values, groups: groupSelection() }, undefined, newId),
  ).toEqual({ id: 'new', ...values })
  expect(
    entryOf(
      { ...values, groups: { initial: ['team'], ids: [] } },
      current,
      newId,
    ),
  ).not.toHaveProperty('visibleGroupIds')
  expect(
    entryOf(
      { ...values, groups: { initial: [], ids: ['design'] } },
      undefined,
      newId,
    ).visibleGroupIds,
  ).toEqual(['design'])
})

it('reads the project again after a change by either administrator', async () => {
  const first = { revision: 1, entries: [stories] }
  const next = { revision: 2, entries: [bugs] }
  let kept: Navigation = first
  const change = (update: (now: Navigation) => Navigation) => {
    kept = update(kept)
  }
  const readings: Navigation[] = []
  const refresh = () => {
    readings.push(kept)
    return Promise.resolve()
  }
  expect(await afterSave('refused', change, refresh)).toBe('refused')
  expect(readings).toEqual([])
  expect(await afterSave('stale', change, refresh)).toBe('stale')
  expect(readings).toEqual([first])
  expect(await afterSave(next, change, refresh)).toBeUndefined()
  expect(readings).toEqual([first, next])
  // An older answer does not replace a newer one.
  expect(await afterSave(first, change, refresh)).toBeUndefined()
  expect(readings).toEqual([first, next, next])
})

it('adds, changes and removes an entry', () => {
  expect(putEntry([stories], bugs)).toEqual([stories, bugs])
  expect(putEntry([stories, bugs], { ...stories, hidden: true })).toEqual([
    { ...stories, hidden: true },
    bugs,
  ])
  expect(dropEntry([stories, bugs], 'stories')).toEqual([bugs])
})

it('keeps what others added when it sets an order', () => {
  const tests = entry('tests')
  expect(orderEntries([stories, bugs, tests], ['bugs', 'stories'])).toEqual([
    bugs,
    stories,
    tests,
  ])
  // Somebody else removed one of them.
  expect(orderEntries([bugs], ['stories', 'bugs'])).toEqual([bugs])
})

it('names the types that people cannot find', () => {
  const type = (id: string, disabled = false) => ({
    id,
    key: id,
    name: id,
    fieldBindings: [],
    roleIds: [],
    workflowIds: [],
    ...(disabled && { disabled }),
  })
  const definition: Definition = {
    relations: [],
    fields: [],
    forms: [],
    roles: [],
    workflows: [],
    types: [type('story'), type('bug'), type('idea', true)],
  }
  const missing = typesWithoutEntry(definition, [stories])
  expect(missing.map(({ id }) => id)).toEqual(['bug'])
})
