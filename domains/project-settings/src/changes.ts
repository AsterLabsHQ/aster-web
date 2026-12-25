import type { Change, Definition } from './api'

type Named = { readonly id: string }

function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === 'object' && value !== null
}

// The order of the names in an object says nothing, and the server may leave out what is empty.
export function same(a: unknown, b: unknown): boolean {
  if (a === b) return true
  if (Array.isArray(a) || Array.isArray(b))
    return (
      Array.isArray(a) &&
      Array.isArray(b) &&
      a.length === b.length &&
      a.every((item, i) => same(item, b.at(i)))
    )
  if (!isRecord(a) || !isRecord(b)) return false
  const left = new Map(Object.entries(a))
  const right = new Map(Object.entries(b))
  return [...new Set([...left.keys(), ...right.keys()])].every((name) =>
    same(left.get(name), right.get(name)),
  )
}

// What happened to each object of a list since it was published.
export function changesOf<Item extends Named>(
  before: readonly Item[],
  after: readonly Item[],
): ReadonlyMap<string, Change['action']> {
  const old = new Map(before.map((item) => [item.id, item]))
  const now = new Set(after.map(({ id }) => id))
  const changes = new Map<string, Change['action']>()
  for (const item of after) {
    const previous = old.get(item.id)
    if (!previous) changes.set(item.id, 'added')
    else if (!same(previous, item)) changes.set(item.id, 'updated')
  }
  for (const { id } of before) if (!now.has(id)) changes.set(id, 'removed')
  return changes
}

// Whether publishing would change anything. The version stands in the definition too.
export function isChanged(published: Definition, draft: Definition) {
  return !same({ ...published, revision: 0 }, { ...draft, revision: 0 })
}
