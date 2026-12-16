import { z } from 'zod'
import { type address, logFailure, parseSearch } from '@aster/platform/browser'

const id = z.string().regex(/^[a-zA-Z0-9_-]{1,128}$/)
const drawer = z.strictObject({ record: id.optional() })
const view = z.strictObject({ spaceId: id, projectId: id, viewId: id })
const empty = z.strictObject({})
export const validateDrawer = (value: unknown) => drawer.parse(value)
export const validView = (params: unknown) => view.safeParse(params).success
export const validateEmpty = (value: unknown) => empty.parse(value)

export function validAddress({
  pathname,
  search,
  hash,
}: ReturnType<typeof address>) {
  if (hash) return false
  const query = parseSearch(search)
  return /^\/s\/[^/]+\/p\/[^/]+\/v\/[^/]+\/?$/.test(pathname)
    ? drawer.safeParse(query).success
    : Object.keys(query).length === 0
}

export class AssetLoadFailure extends Error {}
export function errorMessage(error: unknown) {
  if (
    error instanceof Error &&
    'kind' in error &&
    error.kind === 'contract-drift'
  )
    return 'drift'
  if (error instanceof AssetLoadFailure) return 'loadFailure'
  if (
    error instanceof z.ZodError ||
    (error instanceof Error && error.cause instanceof z.ZodError)
  )
    return 'badLink'
  return 'failure'
}

export function reportError(error: unknown) {
  // Never serialize exceptions, route state, or the URL.
  logFailure(errorMessage(error))
}
