import type { IconName } from '@aster/ui/icons'
import type { Definition, Relation } from '../api'
import { nameProblem } from '../limits'

export const relationIcon: IconName = 'Link'

// What a person enters about a relation.
export type RelationValues = {
  readonly name: string
  readonly reverseName: string
  // Empty until somebody chose one.
  readonly sourceTypeId: string
  readonly targetTypeId: string
  readonly hierarchy: boolean
  readonly sourceMax: number | undefined
  readonly targetMax: number | undefined
}

export function valuesOf(relation: Relation | undefined): RelationValues {
  return {
    name: relation?.name ?? '',
    reverseName: relation?.reverseName ?? '',
    sourceTypeId: relation?.sourceTypeId ?? '',
    targetTypeId: relation?.targetTypeId ?? '',
    hierarchy: relation?.hierarchy === true,
    sourceMax: relation?.sourceMax,
    targetMax: relation?.targetMax,
  }
}

export const isComplete = ({
  reverseName,
  sourceTypeId,
  targetTypeId,
}: RelationValues) =>
  nameProblem(reverseName) === undefined &&
  sourceTypeId !== '' &&
  targetTypeId !== ''

// Only some values of a field allow the relation. The app does not show that yet.
type Limited = Relation & {
  readonly targetFieldId?: string
  readonly targetOptionId?: string
}

// The relation as it goes into the configuration. What this form does not know stays, as
// long as it still fits.
export function relationOf(
  values: RelationValues,
  before: Limited | undefined,
  newId: () => string,
): Relation {
  const { sourceTypeId, targetTypeId, hierarchy, sourceMax, targetMax } = values
  const {
    targetFieldId,
    targetOptionId,
    sourceMax: _sourceMax,
    targetMax: _targetMax,
    hierarchy: _hierarchy,
    ...rest
  }: Partial<Limited> = before ?? {}
  // The field belongs to the type. A parent takes every child of the other type.
  const limited = !hierarchy && before?.targetTypeId === targetTypeId
  return {
    ...rest,
    id: before?.id ?? newId(),
    name: values.name.trim(),
    reverseName: values.reverseName.trim(),
    sourceTypeId,
    targetTypeId,
    ...(limited && targetFieldId !== undefined && { targetFieldId }),
    ...(limited && targetOptionId !== undefined && { targetOptionId }),
    // A child has one parent.
    ...(hierarchy
      ? { hierarchy, targetMax: 1 }
      : {
          ...(sourceMax !== undefined && { sourceMax }),
          ...(targetMax !== undefined && { targetMax }),
        }),
  }
}

export function putRelation(
  definition: Definition,
  relation: Relation,
): Definition {
  const { relations } = definition
  return {
    ...definition,
    relations: relations.some(({ id }) => id === relation.id)
      ? relations.map((one) => (one.id === relation.id ? relation : one))
      : [...relations, relation],
  }
}

export const dropRelation = (
  definition: Definition,
  relationId: string,
): Definition => ({
  ...definition,
  relations: definition.relations.filter(({ id }) => id !== relationId),
})
