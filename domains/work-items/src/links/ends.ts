import type { Link, LinkedItem, Relation } from './api'

// One end of a relation, as an item of a type sees it.
export type End = {
  readonly key: string
  readonly relationId: string
  // Which end this type is when somebody adds a link.
  readonly direction: LinkedItem['direction']
  // Both ends have one name, so nobody can tell them apart.
  readonly symmetric: boolean
  // What the items at the other end are to this one.
  readonly name: string
  readonly otherTypeId: string
}

// Whether an item hangs on this end.
export function isAt(
  { relationId, direction, symmetric }: End,
  item: Pick<LinkedItem, 'relationId' | 'direction'>,
) {
  return (
    item.relationId === relationId &&
    (symmetric || item.direction === direction)
  )
}

// A relation of a type with itself has two ends, unless both have the same name.
export function endsOf(
  relations: readonly Relation[],
  typeId: string,
): readonly End[] {
  return relations.flatMap(
    ({ id, name, reverseName, sourceTypeId, targetTypeId }) => {
      const symmetric = sourceTypeId === targetTypeId && name === reverseName
      const out = {
        key: id + ':outbound',
        relationId: id,
        direction: 'outbound',
        symmetric,
        name,
        otherTypeId: targetTypeId,
      } as const
      const back = {
        key: id + ':inbound',
        relationId: id,
        direction: 'inbound',
        symmetric,
        name: reverseName,
        otherTypeId: sourceTypeId,
      } as const
      return [
        ...(sourceTypeId === typeId ? [out] : []),
        ...(targetTypeId === typeId && !symmetric ? [back] : []),
      ]
    },
  )
}

// The linked items by the end that they hang on, in the order of the project. Two pages
// can give the same one when the list changed in between.
export function groupLinks(ends: readonly End[], items: readonly LinkedItem[]) {
  const once = [
    ...new Map(items.map((item) => [idOfLink(item), item])).values(),
  ]
  return ends.map((end) => ({
    end,
    items: once.filter((item) => isAt(end, item)),
  }))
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
