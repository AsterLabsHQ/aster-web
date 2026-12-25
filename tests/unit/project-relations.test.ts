import { expect, it } from 'vitest'
import type {
  Definition,
  Relation,
} from '../../domains/project-settings/src/api'
import {
  dropRelation,
  isComplete,
  putRelation,
  relationOf,
  valuesOf,
} from '../../domains/project-settings/src/relations/form'
import { dropType } from '../../domains/project-settings/src/types/edit'

const blocks: Relation = {
  id: 'blocks',
  name: 'Blocks',
  reverseName: 'Blocked by',
  sourceTypeId: 'story',
  targetTypeId: 'story',
}
// The app does not know that only some values of a field allow it.
const found = {
  id: 'found',
  name: 'Bugs',
  reverseName: 'Found in',
  sourceTypeId: 'story',
  targetTypeId: 'bug',
  sourceMax: 20,
  targetFieldId: 'severity',
  targetOptionId: 'high',
}
const parts: Relation = {
  id: 'parts',
  name: 'Parts',
  reverseName: 'Part of',
  sourceTypeId: 'story',
  targetTypeId: 'bug',
  targetMax: 1,
  hierarchy: true,
}
const definition: Definition = {
  fields: [],
  types: [],
  forms: [],
  roles: [],
  workflows: [],
  relations: [blocks, found, parts],
}
const newId = () => 'new-relation'

it('changes nothing when somebody only opens and saves a relation', () => {
  for (const relation of definition.relations) {
    const next = relationOf(valuesOf(relation), relation, newId)
    expect(next).toEqual(relation)
    expect(putRelation(definition, next)).toEqual(definition)
  }
})

it('needs two types and a name for both sides', () => {
  const values = valuesOf(blocks)
  expect(isComplete(values)).toBe(true)
  expect(isComplete(valuesOf(undefined))).toBe(false)
  expect(isComplete({ ...values, reverseName: ' ' })).toBe(false)
  expect(isComplete({ ...values, reverseName: 'x'.repeat(121) })).toBe(false)
  expect(isComplete({ ...values, sourceTypeId: '' })).toBe(false)
  expect(isComplete({ ...values, targetTypeId: '' })).toBe(false)
})

it('adds a relation at the end', () => {
  const relation = relationOf(
    { ...valuesOf(blocks), name: ' Copies ', reverseName: ' Copied by ' },
    undefined,
    newId,
  )
  expect(relation).toEqual({
    id: 'new-relation',
    name: 'Copies',
    reverseName: 'Copied by',
    sourceTypeId: 'story',
    targetTypeId: 'story',
  })
  expect(putRelation(definition, relation).relations).toEqual([
    ...definition.relations,
    relation,
  ])
})

it('gives a child one parent and no other limit', () => {
  const next = relationOf({ ...valuesOf(found), hierarchy: true }, found, newId)
  expect(next).toEqual({
    ...parts,
    id: 'found',
    name: 'Bugs',
    reverseName: 'Found in',
  })
  // Without the tree, the limits that somebody set before count again.
  const values = { ...valuesOf(parts), hierarchy: false, targetMax: undefined }
  expect(relationOf(values, parts, newId)).toEqual({
    id: 'parts',
    name: 'Parts',
    reverseName: 'Part of',
    sourceTypeId: 'story',
    targetTypeId: 'bug',
  })
})

it('forgets the category when the type that has the field changes', () => {
  const next = relationOf(
    { ...valuesOf(found), targetTypeId: 'story' },
    found,
    newId,
  )
  expect(next).toEqual({
    id: 'found',
    name: 'Bugs',
    reverseName: 'Found in',
    sourceTypeId: 'story',
    targetTypeId: 'story',
    sourceMax: 20,
  })
})

it('goes on its own, and with either of its types', () => {
  expect(dropRelation(definition, 'found').relations).toEqual([blocks, parts])
  expect(dropType(definition, 'bug').relations).toEqual([blocks])
  expect(dropType(definition, 'story').relations).toEqual([])
})
