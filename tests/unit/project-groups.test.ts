import { connectDefinition } from '@aster/transport/definition'
import { afterEach, expect, it, vi } from 'vitest'
import {
  changedRules,
  emptyRules,
  putActions,
  valuesOf,
  withChoice,
  withWho,
} from '../../domains/project-settings/src/actions/form'
import {
  groupChoices,
  groupLimit,
} from '../../domains/project-settings/src/groups'
import type {
  Definition,
  ItemType,
} from '../../domains/project-settings/src/api'

const directory = [
  { id: 'paused', name: 'Finance', active: false },
  { id: 'design', name: 'Design', active: true, spaceId: 'home' },
  { id: 'global', name: 'Design', active: true },
  { id: 'old', name: 'Former team', active: false },
]
const labels = {
  removed: 'Removed group',
  inactive: (name: string) => name + ' (inactive)',
  space: (name: string) => name + ' (space)',
  organization: (name: string) => name + ' (organization)',
}

const type: ItemType = {
  id: 'story',
  key: 'story',
  name: 'Story',
  roleIds: [],
  workflowIds: [],
  fieldBindings: [],
  actionPolicy: { create: { groupIds: ['missing', 'paused'] } },
}
const definition: Definition = {
  fields: [],
  types: [type],
  roles: [],
  forms: [],
  workflows: [],
  relations: [],
}

it('labels selected unavailable groups and distinguishes same-named space and organization groups', () => {
  const choices = groupChoices(directory, ['missing', 'paused'], labels)
  expect(choices).toEqual([
    { id: 'missing', name: 'Removed group' },
    { id: 'paused', name: 'Finance (inactive)' },
    { id: 'design', name: 'Design (space)', disabled: false },
    { id: 'global', name: 'Design (organization)', disabled: false },
  ])
  const full = Array.from(
    { length: groupLimit },
    (_, i) => 'group-' + String(i),
  )
  const options = groupChoices(directory, full, labels)
  expect(options[0]).toEqual({ id: 'group-0', name: 'Removed group' })
  expect(options.at(-1)).toMatchObject({ id: 'global', disabled: true })
})

it('keeps unavailable groups when adding a grant and rebases only explicit changes after a conflict', () => {
  const start = valuesOf(type)
  const create = start.rules.find(({ action }) => action === 'create')
  if (!create) throw new Error('missing create')
  expect(create.who).toBe('people')
  expect(create.groups.ids).toEqual(['missing', 'paused'])
  const add = withChoice(start, {
    ...create,
    groups: { ...create.groups, ids: [...create.groups.ids, 'design'] },
  })
  const changes = changedRules(add, start)
  expect(
    putActions(definition, type.id, changes).types[0]?.actionPolicy,
  ).toEqual({
    create: { groupIds: ['missing', 'paused', 'design'] },
  })
  const other = {
    ...type,
    actionPolicy: {
      create: { groupIds: ['missing', 'late'], applications: true },
    },
  }
  const rebased = putActions(
    { ...definition, types: [other] },
    type.id,
    changes,
  )
  expect(rebased.types[0]?.actionPolicy).toEqual({
    create: { groupIds: ['missing', 'late', 'design'], applications: true },
  })
  const remove = withChoice(start, {
    ...create,
    groups: { ...create.groups, ids: [] },
  })
  expect(emptyRules(remove)).toEqual(['create'])
})

it('grants a team summary by group alone and distinguishes off from administrators only', () => {
  const start = valuesOf(type)
  const team = start.rules.find(({ action }) => action === 'teamWorkload')
  if (!team) throw new Error('missing team workload')
  expect(team.who).toBe('usual')
  const choice = {
    ...withWho(team, 'people'),
    groups: { ...team.groups, ids: ['design'] },
  }
  expect(emptyRules(withChoice(start, choice))).toEqual([])
  const saved = putActions(definition, type.id, [choice])
  expect(saved.types[0]?.actionPolicy).toEqual({
    ...type.actionPolicy,
    teamWorkload: { groupIds: ['design'] },
  })
  expect(
    putActions(saved, type.id, [withWho(choice, 'admins')]).types[0]
      ?.actionPolicy?.teamWorkload,
  ).toEqual({})
  expect(
    putActions(saved, type.id, [withWho(choice, 'usual')]).types[0]
      ?.actionPolicy,
  ).toEqual(type.actionPolicy)
})

afterEach(() => {
  vi.unstubAllGlobals()
})

it('checks group lists and keeps the untouched parts of a visibility rule', async () => {
  const rule = {
    id: 'one',
    name: 'One',
    match: 'always',
    conditions: [],
    groupIds: ['design'],
    managersOf: [{ source: 'creator', scope: 'chain' }],
  }
  const draft = (change: object) => ({
    revision: 1,
    baseProjectRevision: 2,
    configuration: { ...definition, types: [{ ...type, ...change }] },
  })
  const answer = draft({ readGroupIds: ['design'], visibilityRules: [rule] })
  vi.stubGlobal('fetch', () => Promise.resolve(Response.json(answer)))
  const api = connectDefinition(() => 'csrf')
  expect(await api.readDraft('apollo', new AbortController().signal)).toEqual(
    answer,
  )
  await expect(
    api.saveDraft(
      'apollo',
      draft({ readGroupIds: ['duplicate', 'duplicate'] }),
    ),
  ).rejects.toThrow('TRANSPORT_BODY')
  await expect(
    api.saveDraft(
      'apollo',
      draft({ visibilityRules: [{ ...rule, groupIds: [9] }] }),
    ),
  ).rejects.toThrow('TRANSPORT_BODY')
  await expect(
    api.saveDraft(
      'apollo',
      draft({ actionPolicy: { teamWorkTime: { groupIds: [null] } } }),
    ),
  ).rejects.toThrow('TRANSPORT_BODY')
  await expect(
    api.saveDraft(
      'apollo',
      draft({
        actionPolicy: {
          teamWorkload: { groupIds: ['design'], applications: true },
        },
      }),
    ),
  ).rejects.toThrow('TRANSPORT_BODY')
})
