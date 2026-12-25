import { expect, it } from 'vitest'
import type { Definition, Role } from '../../domains/project-settings/src/api'
import {
  dropRole,
  putRole,
  typesWith,
} from '../../domains/project-settings/src/roles/edit'
import { fittingRoles } from '../../domains/project-settings/src/roles/fitting'
import { roleOf, valuesOf } from '../../domains/project-settings/src/roles/form'

const owner: Role = { id: 'owner', key: 'owner', name: 'Owner' }
const testers: Role = {
  id: 'tester',
  key: 'tester',
  name: 'Tester',
  multiple: true,
}
const type = (id: string, roleIds: string[]) => ({
  id,
  key: id,
  name: id,
  // The app does not know who may read a field.
  fieldBindings: [{ fieldId: 'cost', readRoleIds: ['owner'] }],
  roleIds,
  workflowIds: [],
})
const form = (typeId: string, requiredRoleIds?: string[]) => ({
  id: typeId + '-new',
  key: typeId + '-new',
  name: typeId,
  typeId,
  context: 'create',
  fields: [],
  ...(requiredRoleIds && { requiredRoleIds }),
})
const definition: Definition = {
  relations: [],
  fields: [],
  workflows: [],
  roles: [owner, testers],
  types: [type('story', ['owner', 'tester']), type('bug', ['owner'])],
  forms: [form('story', ['owner', 'tester']), form('bug', ['owner'])],
}
const newId = () => '0000-abcdefgh'

it('changes nothing when somebody only opens and saves a role', () => {
  for (const role of definition.roles) {
    const values = valuesOf(definition, role)
    const next = roleOf(values, role, newId)
    expect(next).toEqual(role)
    expect(putRole(definition, next, new Set(values.typeIds))).toEqual(
      definition,
    )
  }
})

it('adds a role for the types that somebody chose', () => {
  const values = { name: ' Reviewer ', multiple: false, typeIds: ['bug'] }
  const role = roleOf(values, undefined, newId)
  expect(role).toEqual({
    id: '0000-abcdefgh',
    key: 'role_abcdefgh',
    name: 'Reviewer',
  })
  const next = putRole(definition, role, new Set(values.typeIds))
  expect(next.roles.at(-1)).toBe(role)
  expect(typesWith(next, role.id).map(({ id }) => id)).toEqual(['bug'])
  expect(next.types[0]).toBe(definition.types[0])
  expect(next.forms).toEqual(definition.forms)
})

it('takes a role away from a type and from what a new item needs', () => {
  const next = putRole(definition, owner, new Set(['bug']))
  expect(next.types.map(({ roleIds }) => roleIds)).toEqual([
    ['tester'],
    ['owner'],
  ])
  expect(next.forms).toEqual([
    form('story', ['tester']),
    form('bug', ['owner']),
  ])
  const gone = dropRole(definition, 'owner')
  expect(gone.roles).toEqual([testers])
  // Nothing asks for nobody.
  expect(gone.forms).toEqual([form('story', ['tester']), form('bug')])
})

it('never opens a field to everybody because a role goes', () => {
  expect(dropRole(definition, 'owner').types[0]?.fieldBindings).toEqual(
    definition.types[0]?.fieldBindings,
  )
})

it('offers the roles that every type has', () => {
  const ids = (typeIds: string[], chosen: string[] = []) =>
    fittingRoles(
      definition,
      definition.types.filter(({ id }) => typeIds.includes(id)),
      chosen,
    ).map(({ id }) => id)
  expect(ids(['story', 'bug'])).toEqual(['owner'])
  expect(ids(['story', 'bug'], ['tester'])).toEqual(['owner', 'tester'])
  expect(ids([])).toEqual(['owner', 'tester'])
})
