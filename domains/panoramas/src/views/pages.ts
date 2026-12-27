import type { PanoramaItem, PanoramaPage, Place, Refusal } from '../data/api'

export function placeOf({ project, record }: PanoramaItem): Place {
  return { projectId: project.id, recordId: record.id }
}

export function keyOf({ projectId, recordId }: Place) {
  return JSON.stringify([projectId, recordId])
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
  if (
    previous.revision !== next.revision ||
    previous.ids.length !== next.ids.length ||
    previous.ids.some((id, index) => id !== next.ids.at(index))
  )
    return 'cursor'
  return
}
