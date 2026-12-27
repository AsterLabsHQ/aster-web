import { expect, it } from 'vitest'
import {
  limitFields,
  openLimits,
  putAccess,
  ruleChoices,
  valuesOf,
  withLimit,
} from '../../domains/project-settings/src/access/form'
import { groupSelection } from '../../domains/project-settings/src/groups'
import { roleChoices } from '../../domains/project-settings/src/roles/fitting'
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
const group = {
  read: [],
  write: [],
  readGroups: groupSelection(),
  writeGroups: groupSelection(),
}

it('changes nothing when somebody only opens and saves', () => {
  expect(values).toEqual({
    participants: false,
    groups: groupSelection(),
    rules: [],
    limits: [
      { ...group, id: 'price', read: ['owner'] },
      { ...group, id: 'salary', writeGroups: groupSelection(['hr']) },
    ],
    removed: [],
  })
  expect(openLimits(values)).toEqual([])
  expect(putAccess(definition, 'story', values)).toEqual(definition)
})

it('changes group requirements by id while keeping field roles and the current visibility conditions', () => {
  const restricted = {
    id: 'high',
    name: 'High risk',
    match: 'all',
    conditions: [{ fieldId: 'price', operator: 'equals', value: 1 }],
    groupIds: ['missing'],
  }
  const before = {
    ...story,
    readGroupIds: ['disabled'],
    visibilityRules: [restricted],
  }
  const current = {
    ...restricted,
    conditions: [{ fieldId: 'price', operator: 'equals', value: 2 }],
  }
  const draft = {
    ...definition,
    types: [{ ...before, visibilityRules: [current] }],
  }
  const access = valuesOf(before)
  const edited = {
    ...access,
    groups: { ...access.groups, ids: ['disabled', 'finance'] },
    rules: [{ id: 'high', groups: { initial: ['missing'], ids: ['finance'] } }],
    limits: access.limits.map((limit) =>
      limit.id === 'price'
        ? {
            ...limit,
            readGroups: { ...limit.readGroups, ids: ['finance'] },
            writeGroups: { ...limit.writeGroups, ids: ['leads'] },
          }
        : limit,
    ),
  }
  expect(openLimits(edited)).toEqual([])
  expect(putAccess(draft, 'story', edited).types[0]).toEqual({
    ...before,
    readGroupIds: ['disabled', 'finance'],
    visibilityRules: [{ ...current, groupIds: ['finance'] }],
    fieldBindings: [
      {
        ...story.fieldBindings[0],
        readGroupIds: ['finance'],
        writeGroupIds: ['leads'],
      },
      ...story.fieldBindings.slice(1),
    ],
  })
  const emptied = {
    ...access,
    rules: [{ id: 'high', groups: { initial: ['missing'], ids: [] } }],
  }
  expect(ruleChoices(emptied, before)[0]?.missing).toBe(true)
  expect(
    ruleChoices(emptied, {
      ...before,
      visibilityRules: [{ ...restricted, participants: true }],
    })[0]?.missing,
  ).toBe(false)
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
  const old = { id: 'old', name: 'Removed' }
  expect(roleChoices([owner], ['owner', 'old'], 'Removed')).toEqual([
    owner,
    old,
  ])
  expect(roleChoices([owner], ['owner'], 'Removed')).toEqual([owner])
  expect(roleChoices([owner], [], 'Removed')).toEqual([owner])
})
