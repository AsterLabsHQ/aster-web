import type { PanoramaItem, PanoramaPage, Place, Refusal } from '../data/api'

export function placeOf({ project, record }: PanoramaItem): Place {
  return { projectId: project.id, recordId: record.id }
}

export function keyOf({ projectId, recordId }: Place) {
  return JSON.stringify([projectId, recordId])
}

// A selected row can lie on a page that is no longer in memory.
export function placeFrom(key: string): Place | undefined {
  const parsed: unknown = JSON.parse(key)
  const parts: readonly unknown[] = Array.isArray(parsed) ? parsed : []
  const [projectId, recordId] = parts
  return typeof projectId === 'string' && typeof recordId === 'string'
    ? { projectId, recordId }
    : undefined
}

export type Part = {
  readonly cursor: string | undefined
  readonly nextCursor?: string
  readonly revision?: string
  readonly refusal?: Refusal
  readonly ids: readonly string[]
  readonly items: readonly PanoramaItem[] | undefined
}

export function partOf(page: PanoramaPage | Refusal, cursor?: string): Part {
  if (typeof page === 'string')
    return { cursor, refusal: page, ids: [], items: undefined }
  return {
    cursor,
    revision: page.viewRevision,
    ...(page.nextCursor !== undefined && { nextCursor: page.nextCursor }),
    ids: page.items.map((item) => keyOf(placeOf(item))),
    items: page.items,
  }
}

export type Range = { readonly start: number; readonly end: number }

function sameOrder(a: readonly string[], b: readonly string[]) {
  return (
    a === b || (a.length === b.length && a.every((id, i) => id === b.at(i)))
  )
}

type Layout = {
  readonly pages: readonly (readonly string[])[]
  readonly revision: number
}

// A refresh can reorder rows without changing the number of items. Eviction keeps the IDs.
export function layoutOf(parts: readonly Part[], previous?: Layout): Layout {
  if (
    previous &&
    previous.pages.length === parts.length &&
    parts.every((part, index) => {
      const ids = previous.pages.at(index)
      return ids !== undefined && sameOrder(ids, part.ids)
    })
  )
    return previous
  return {
    pages: parts.map((part) => part.ids),
    revision: previous ? previous.revision + 1 : 0,
  }
}

// Keep the cursor and row identities so a return to this range can read exactly that page.
export function windowOf(parts: readonly Part[], range: Range) {
  const revision = parts.at(0)?.revision
  const missing: Part[] = []
  const kept: { part: Part; distance: number }[] = []
  const rows = new Map<number, PanoramaItem>()
  const ids: string[] = []
  let refusal: Refusal | undefined
  for (const part of parts) {
    if (part.refusal || part.revision !== revision) {
      refusal = part.refusal ?? 'cursor'
      break
    }
    const start = ids.length
    ids.push(...part.ids)
    const end = ids.length
    if (!part.items) {
      if (start < range.end && end > range.start) missing.push(part)
      continue
    }
    part.items.forEach((item, index) => rows.set(start + index, item))
    kept.push({
      part,
      distance: Math.max(0, start - range.end, range.start - end),
    })
  }
  const drop = new Set(
    kept
      .sort((a, b) => a.distance - b.distance)
      .slice(12)
      .map(({ part }) => part),
  )
  return { revision, ids, rows, missing, drop, refusal }
}

// Even when the settings match, the order may have changed after an item edit.
export function checkPart(previous: Part, next: Part): Refusal | undefined {
  if (next.refusal) return next.refusal
  if (previous.revision !== next.revision || !sameOrder(previous.ids, next.ids))
    return 'cursor'
  return
}
