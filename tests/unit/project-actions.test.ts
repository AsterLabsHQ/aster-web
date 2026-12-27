import { connectDefinition } from '@aster/transport/definition'
import { build, type PluginOption } from 'vite'
import { afterEach, expect, it, vi } from 'vitest'
import {
  changedRules,
  emptyRules,
  ruledCount,
  putActions,
  valuesOf,
  withChoice,
  withPeopleGrant,
  withRoles,
  withWho,
  type ActionValues,
} from '../../domains/project-settings/src/actions/form'
import {
  actions,
  choicesFor,
  peopleGrantsOf,
  takesRoles,
} from '../../domains/project-settings/src/actions/kinds'
import type {
  ActionName,
  Definition,
  ItemType,
} from '../../domains/project-settings/src/api'
import {
  dropRole,
  putRole,
} from '../../domains/project-settings/src/roles/edit'

const teamRules = {
  teamWorkTime: { projectEditors: true },
  teamWorkload: { assignees: true },
}

const story: ItemType = {
  id: 'story',
  key: 'story',
  name: 'Story',
  fieldBindings: [{ fieldId: 'size' }],
  roleIds: ['owner'],
  workflowIds: [],
  actionPolicy: {
    ...teamRules,
    create: {
      projectEditors: true,
      applications: true,
      groupIds: ['ops'],
    },
    update: {},
    export: { groupIds: ['analysts'] },
  },
}

const task: ItemType = {
  id: 'task',
  key: 'task',
  name: 'Task',
  isTask: true,
  fieldBindings: [],
  roleIds: [],
  workflowIds: [],
}

const definition: Definition = {
  relations: [],
  fields: [],
  forms: [],
  roles: [{ id: 'owner', key: 'owner', name: 'Owner' }],
  workflows: [],
  types: [story, task],
}

const choiceAt = (values: ActionValues, action: ActionName) => {
  const found = values.rules.find((one) => one.action === action)
  if (!found) throw new Error('missing action: ' + action)
  return found
}

it('offers the actions and grants of the contract in order', () => {
  expect(actions).toEqual([
    'create',
    'update',
    'batchUpdate',
    'transition',
    'archive',
    'restore',
    'delete',
    'recover',
    'export',
    'teamWorkTime',
    'teamWorkload',
  ])
  expect(peopleGrantsOf('create')).toEqual(['projectEditors'])
  expect(takesRoles('create')).toBe(false)
  for (const action of actions) {
    if (action !== 'create') {
      expect(peopleGrantsOf(action)).toEqual([
        'projectEditors',
        'creator',
        'assignees',
      ])
      expect(takesRoles(action)).toBe(true)
    }
  }
  expect(choicesFor('update').map(({ value }) => value)).toEqual([
    'usual',
    'admins',
    'people',
  ])
  for (const action of ['teamWorkTime', 'teamWorkload'] as const) {
    expect(choicesFor(action)).toEqual([
      { value: 'usual', label: 'actionOff' },
      { value: 'admins', label: 'actionAdmins' },
      { value: 'people', label: 'actionPeople' },
    ])
  }
  // Missing rules on delete and recover already mean administrators only.
  for (const action of ['delete', 'recover'] as const) {
    expect(choicesFor(action)).toEqual([
      { value: 'usual', label: 'actionAdmins' },
      { value: 'people', label: 'actionPeople' },
    ])
  }
})

it('changes nothing when somebody only opens and saves', () => {
  const values = valuesOf(story)
  expect(ruledCount(values)).toBe(5)
  expect(emptyRules(values)).toEqual([])
  expect(putActions(definition, 'story', values.rules)).toEqual(definition)

  const plainValues = valuesOf(task)
  expect(ruledCount(plainValues)).toBe(0)
  expect(putActions(definition, 'task', plainValues.rules)).toEqual(definition)

  // An explicit empty rule on delete means the same default and stays untouched on save.
  const withEmptyDelete: ItemType = {
    ...task,
    actionPolicy: { delete: {} },
  }
  const withDeleteDef: Definition = {
    ...definition,
    types: [withEmptyDelete],
  }
  expect(ruledCount(valuesOf(withEmptyDelete))).toBe(0)
  expect(
    putActions(withDeleteDef, 'task', valuesOf(withEmptyDelete).rules),
  ).toEqual(withDeleteDef)
})

it('refuses a rule for certain people without any grant, and saves valid grants', () => {
  let values = valuesOf(task)
  const chosen = withWho(choiceAt(values, 'transition'), 'people')
  values = withChoice(values, chosen)
  expect(emptyRules(values)).toEqual(['transition'])

  // Create ignores item-bound grants even if passed to helpers.
  const createChoice = withRoles(
    withPeopleGrant(
      withWho(choiceAt(values, 'create'), 'people'),
      'creator',
      true,
    ),
    ['owner'],
  )
  expect(createChoice.people).toEqual([])
  expect(createChoice.roleIds).toEqual([])

  const granted = withRoles(
    withPeopleGrant(
      withPeopleGrant(chosen, 'assignees', true),
      'creator',
      true,
    ),
    ['owner'],
  )
  // People grants stay in canonical order.
  expect(granted.people).toEqual(['creator', 'assignees'])
  values = withChoice(values, granted)
  values = withChoice(values, withWho(choiceAt(values, 'archive'), 'admins'))
  values = withChoice(
    values,
    withPeopleGrant(
      withWho(choiceAt(values, 'delete'), 'people'),
      'projectEditors',
      true,
    ),
  )
  expect(emptyRules(values)).toEqual([])
  expect(ruledCount(values)).toBe(3)

  const { types } = putActions(definition, 'task', values.rules)
  expect(types[1]).toEqual({
    ...task,
    actionPolicy: {
      transition: {
        creator: true,
        assignees: true,
        roleIds: ['owner'],
      },
      archive: {},
      delete: { projectEditors: true },
    },
  })
})

it('keeps team rules, applications and groups, and drops actionPolicy when empty', () => {
  let values = valuesOf(story)
  // Unchecking projectEditors on create still leaves applications and groupIds on the rule.
  const createWithoutEditors = withPeopleGrant(
    choiceAt(values, 'create'),
    'projectEditors',
    false,
  )
  values = withChoice(values, createWithoutEditors)
  expect(emptyRules(values)).toEqual([])

  // Add creator grant to export while keeping its groupIds.
  values = withChoice(
    values,
    withPeopleGrant(choiceAt(values, 'export'), 'creator', true),
  )
  // Return update to usual rights.
  values = withChoice(values, withWho(choiceAt(values, 'update'), 'usual'))

  const saved = putActions(definition, 'story', values.rules)
  expect(saved.types[0]?.actionPolicy).toEqual({
    ...teamRules,
    create: {
      applications: true,
      groupIds: ['ops'],
    },
    export: {
      creator: true,
      groupIds: ['analysts'],
    },
  })

  // Clearing every rule on a type without team rules omits actionPolicy completely.
  const limitedTask: ItemType = {
    ...task,
    actionPolicy: { update: {}, delete: { projectEditors: true } },
  }
  let cleared = valuesOf(limitedTask)
  cleared = withChoice(cleared, withWho(choiceAt(cleared, 'update'), 'usual'))
  cleared = withChoice(cleared, withWho(choiceAt(cleared, 'delete'), 'usual'))
  const afterClear = putActions(
    { ...definition, types: [limitedTask] },
    'task',
    cleared.rules,
  )
  expect(afterClear.types[0]).toEqual(task)
  expect(afterClear.types[0]).not.toHaveProperty('actionPolicy')
})

it('keeps a rule that somebody else changed and this person did not', () => {
  const start = valuesOf(task)
  const values = withChoice(
    start,
    withWho(choiceAt(start, 'archive'), 'admins'),
  )
  const newer: ItemType = {
    ...task,
    actionPolicy: { delete: { projectEditors: true } },
  }
  const { types } = putActions(
    { ...definition, types: [newer] },
    'task',
    changedRules(values, start),
  )
  expect(types).toEqual([
    {
      ...task,
      actionPolicy: { archive: {}, delete: { projectEditors: true } },
    },
  ])
  expect(changedRules(start, start)).toEqual([])
})

it('keeps changes somebody else made to the type in the meantime', () => {
  const start = valuesOf(story)
  let values = start
  values = withChoice(
    values,
    withPeopleGrant(
      withWho(choiceAt(values, 'restore'), 'people'),
      'creator',
      true,
    ),
  )
  const newerTeam = { teamWorkTime: { creator: true } }
  const newerStory: ItemType = {
    ...story,
    name: 'User Story',
    disabled: true,
    visibility: 'participants',
    fieldBindings: [{ fieldId: 'size' }, { fieldId: 'late' }],
    actionPolicy: {
      ...story.actionPolicy,
      ...newerTeam,
    },
  }
  const { types } = putActions(
    { ...definition, types: [newerStory, task] },
    'story',
    changedRules(values, start),
  )
  expect(types[0]).toEqual({
    ...newerStory,
    actionPolicy: {
      ...newerStory.actionPolicy,
      restore: { creator: true },
    },
  })
})

it('keeps gone roles in rules until somebody chooses again, including after role removal', () => {
  const withRoleRule: ItemType = {
    ...story,
    roleIds: ['owner', 'reviewer'],
    actionPolicy: {
      update: { roleIds: ['owner', 'reviewer'] },
    },
  }
  const startDef: Definition = {
    ...definition,
    roles: [
      { id: 'owner', key: 'owner', name: 'Owner' },
      { id: 'reviewer', key: 'reviewer', name: 'Reviewer' },
    ],
    types: [withRoleRule],
  }

  // Removing a role from the type or from the project leaves actionPolicy rules untouched.
  const unbound = putRole(
    startDef,
    { id: 'reviewer', key: 'reviewer', name: 'Reviewer' },
    [],
  )
  expect(unbound.types[0]?.roleIds).toEqual(['owner'])
  expect(unbound.types[0]?.actionPolicy).toEqual(withRoleRule.actionPolicy)

  const dropped = dropRole(startDef, 'reviewer')
  const droppedType = dropped.types[0]
  if (!droppedType) throw new Error('missing type')
  expect(droppedType.roleIds).toEqual(['owner'])
  expect(droppedType.actionPolicy).toEqual(withRoleRule.actionPolicy)

  // Opening and saving another rule never silently drops the gone role.
  let values = valuesOf(droppedType)
  const updateChoice = choiceAt(values, 'update')
  expect(updateChoice.roleIds).toEqual(['owner', 'reviewer'])
  values = withChoice(values, withWho(choiceAt(values, 'archive'), 'admins'))
  const saved = putActions(dropped, 'story', values.rules)
  expect(saved.types[0]?.actionPolicy).toEqual({
    update: { roleIds: ['owner', 'reviewer'] },
    archive: {},
  })
})

afterEach(() => {
  vi.unstubAllGlobals()
})

it('validates and preserves actionPolicy through transport definition schemas', async () => {
  const draftPayload = {
    revision: 1,
    baseProjectRevision: 2,
    configuration: {
      types: [story, task],
      fields: [],
      forms: [],
      roles: definition.roles,
      relations: [],
      workflows: [],
    },
  }
  vi.stubGlobal('fetch', () => Promise.resolve(Response.json(draftPayload)))
  const api = connectDefinition(() => 'csrf')
  const read = await api.readDraft('apollo', new AbortController().signal)
  expect(read.configuration.types[0]?.actionPolicy).toEqual(story.actionPolicy)
  const saved = await api.saveDraft('apollo', draftPayload)
  expect(saved.configuration.types[0]?.actionPolicy).toEqual(story.actionPolicy)
  await expect(
    api.saveDraft('apollo', {
      ...draftPayload,
      configuration: {
        ...draftPayload.configuration,
        types: [
          {
            ...story,
            actionPolicy: { update: { projectEditors: 'yes' } },
          },
        ],
      },
    }),
  ).rejects.toThrow('TRANSPORT_BODY')
})

it('compiles all actions components with React Compiler', async () => {
  const { reactCompiler } = await vi.importActual<{
    reactCompiler: () => PluginOption
  }>('../../tooling/vite-compiler')
  for (const entry of [
    'domains/project-settings/src/actions/section.tsx',
    'domains/project-settings/src/actions/dialog.tsx',
    'domains/project-settings/src/actions/rule-editor.tsx',
  ]) {
    const result = await build({
      configFile: false,
      logLevel: 'silent',
      build: {
        write: false,
        minify: false,
        lib: { entry, formats: ['es'] },
        rolldownOptions: {
          external: (id) => !id.replaceAll('\\', '/').endsWith(entry),
        },
      },
      plugins: [reactCompiler()],
    })
    const outputs = Array.isArray(result) ? result : [result]
    const code = outputs
      .flatMap((one) => ('output' in one ? one.output : []))
      .filter((item) => item.type === 'chunk')
      .map((item) => item.code)
      .join('\n')
    expect(code).toContain('react/compiler-runtime')
  }
})
