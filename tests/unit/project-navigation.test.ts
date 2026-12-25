import { expect, it } from 'vitest'
import type { Definition, Entry } from '../../domains/project-settings/src/api'
import {
  dropEntry,
  orderEntries,
  putEntry,
  typesWithoutEntry,
} from '../../domains/project-settings/src/navigation/edit'

const entry = (id: string, typeId = id): Entry => ({
  id,
  typeId,
  name: id,
  hidden: false,
})
// The app does not know this part of an entry, but it has to stay.
const view = { defaultViewId: 'main' }
const stories = { ...entry('stories', 'story'), ...view }
const bugs = entry('bugs', 'bug')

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
