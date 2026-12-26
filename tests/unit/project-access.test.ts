import { expect, it } from 'vitest'
import {
  limitFields,
  openLimits,
  putAccess,
  roleChoices,
  valuesOf,
  withLimit,
} from '../../domains/project-settings/src/access/form'
import type {
  Definition,
  ItemType,
} from '../../domains/project-settings/src/api'

const story: ItemType = {
  id: 'story',
  key: 'story',
  name: 'Story',
  visibility: 'project',
  fieldBindings: [
    { fieldId: 'price', required: true, readRoleIds: ['owner'] },
    { fieldId: 'size' },
    { fieldId: 'salary', writeGroupIds: ['hr'] },
  ],
  roleIds: ['owner'],
  workflowIds: [],
}
const definition: Definition = {
  relations: [],
  fields: [],
  forms: [],
  roles: [],
  workflows: [],
  types: [story, { ...story, id: 'bug' }],
}
const values = valuesOf(story)
const group = { read: [], write: [], readGroups: false, writeGroups: false }

it('changes nothing when somebody only opens and saves', () => {
  expect(values).toEqual({
    participants: false,
    limits: [
      { ...group, id: 'price', read: ['owner'] },
      { ...group, id: 'salary', writeGroups: true },
    ],
    removed: [],
  })
  expect(openLimits(values)).toEqual([])
  expect(putAccess(definition, 'story', values)).toEqual(definition)
})

it('limits who sees the items and who changes a field', () => {
  const chosen = limitFields(values, ['price', 'size'], story.fieldBindings)
  // Nobody is named yet for the new one.
  expect(openLimits(chosen).map(({ id }) => id)).toEqual(['size'])
  const next = withLimit(chosen, { ...group, id: 'size', write: ['owner'] })
  expect(openLimits(next)).toEqual([])
  const { types } = putAccess(definition, 'story', {
    ...next,
    participants: true,
  })
  expect(types).toEqual([
    {
      ...story,
      visibility: 'participants',
      fieldBindings: [
        { fieldId: 'price', required: true, readRoleIds: ['owner'] },
        { fieldId: 'size', writeRoleIds: ['owner'] },
        // Off the list, so it is open again.
        { fieldId: 'salary' },
      ],
    },
    definition.types[1],
  ])
})

it('leaves the fields that the type got in the meantime', () => {
  const late = { fieldId: 'late' }
  const now = { ...story, fieldBindings: [{ fieldId: 'price' }, late] }
  const { types } = putAccess({ ...definition, types: [now] }, 'story', values)
  expect(types[0]?.fieldBindings).toEqual([
    { fieldId: 'price', readRoleIds: ['owner'] },
    late,
  ])
})

it('shows a removed role only where somebody chose it', () => {
  const owner = { id: 'owner', name: 'Owner' }
  const limit = {
    ...group,
    id: 'price',
    read: ['owner', 'old'],
    write: ['former'],
  }
  const read = [owner, { id: 'old', name: 'Removed' }]
  expect(roleChoices(limit, [owner], 'Removed')).toEqual({
    read,
    write: [owner, { id: 'former', name: 'Removed' }],
  })
  expect(roleChoices({ ...limit, write: ['old'] }, [owner], 'Removed')).toEqual(
    {
      read,
      write: read,
    },
  )
  expect(
    roleChoices({ ...limit, write: [] }, [owner], 'Removed').write,
  ).toEqual([owner])
})
