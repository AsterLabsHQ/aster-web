import type { Definition, Edit, ItemType, TerminationReason } from '../api'
import { same } from '../changes'
import { editOf } from '../edit-of'
import { longestName } from '../limits'

export const mostReasons = 30

export function reasonProblem(reasons: readonly TerminationReason[]) {
  if (reasons.length > mostReasons) return 'count'
  const ids = new Set<string>()
  for (const { id, name } of reasons) {
    if (ids.has(id)) return 'duplicate'
    ids.add(id)
    const size = Array.from(name.trim()).length
    if (size === 0 || size > longestName) return 'name'
  }
  return undefined
}

// Merge membership by ID so the dialog cannot undo a concurrent addition or removal.
export function mergeReasons(
  opened: ItemType,
  current: ItemType,
  reasons: readonly TerminationReason[],
) {
  const original = opened.terminationReasons ?? []
  const latest = current.terminationReasons ?? []
  const kept = reasons.filter(
    ({ id }) =>
      !original.some((one) => one.id === id) ||
      latest.some((one) => one.id === id),
  )
  const added = latest.filter(
    ({ id }) =>
      !original.some((one) => one.id === id) &&
      !reasons.some((one) => one.id === id),
  )
  return [...kept, ...added]
}

// Reordering a reason keeps its identity. Old items still refer to a disabled reason.
export function editReasons(
  opened: ItemType,
  reasons: readonly TerminationReason[],
): Edit {
  return editOf(
    opened,
    (now: Definition) => now.types,
    (now, current) => {
      if (!current) return undefined
      if (same(reasons, opened.terminationReasons ?? [])) return now
      const { terminationReasons: previous, ...rest } = current
      const edited = reasons.map(({ id, name, disabled }) => {
        const before = previous?.find((one) => one.id === id)
        const original = opened.terminationReasons?.find((one) => one.id === id)
        const off =
          original && disabled === original.disabled && before
            ? before.disabled
            : disabled
        const { disabled: _disabled, ...kept }: TerminationReason = before ?? {
          id,
          name,
        }
        return {
          ...kept,
          name: original?.name === name && before ? before.name : name.trim(),
          ...(off !== undefined && { disabled: off }),
        }
      })
      const next = mergeReasons(opened, current, edited)
      if (reasonProblem(next) !== undefined) return undefined
      return {
        ...now,
        types: now.types.map((type) =>
          type === current
            ? { ...rest, ...(next.length > 0 && { terminationReasons: next }) }
            : type,
        ),
      }
    },
  )
}
