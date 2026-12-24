import type { Link, LinkedItem, Relation } from './api'

// One end of a relation, as an item of a type sees it.
export type End = {
  readonly key: string
  readonly relationId: string
  readonly direction: LinkedItem['direction']
  // What the items at the other end are to this one.
  readonly name: string
  readonly otherTypeId: string
}

const keyOf = ({
  relationId,
  direction,
}: Pick<LinkedItem, 'relationId' | 'direction'>) => relationId + ':' + direction

// A relation of a type with itself has two ends.
export function endsOf(
  relations: readonly Relation[],
  typeId: string,
): readonly End[] {
  return relations.flatMap((relation) =>
    (['outbound', 'inbound'] as const).flatMap((direction) => {
      const out = direction === 'outbound'
      if ((out ? relation.sourceTypeId : relation.targetTypeId) !== typeId)
        return []
      return {
        key: keyOf({ relationId: relation.id, direction }),
        relationId: relation.id,
        direction,
        name: out ? relation.name : relation.reverseName,
        otherTypeId: out ? relation.targetTypeId : relation.sourceTypeId,
      }
    }),
  )
}

// The linked items by the end that they hang on, in the order of the project.
export function groupLinks(
  ends: readonly End[],
  items: readonly LinkedItem[],
): readonly { readonly end: End; readonly items: readonly LinkedItem[] }[] {
  return ends
    .map((end) => ({
      end,
      items: items.filter((item) => keyOf(item) === end.key),
    }))
    .filter((group) => group.items.length > 0)
}

export function linkTo(end: End, recordId: string, otherId: string): Link {
  const out = end.direction === 'outbound'
  return {
    relationId: end.relationId,
    sourceId: out ? recordId : otherId,
    targetId: out ? otherId : recordId,
  }
}

export const idOfLink = ({ relationId, sourceId, targetId }: Link) =>
  [relationId, sourceId, targetId].join(':')
