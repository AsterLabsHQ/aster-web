import * as z from 'zod/mini'
import {
  type address,
  fragmentValues,
  logFailure,
  parseSearch,
} from '@aster/platform/browser'

const id = z.string().check(z.regex(/^(?!\.+$)[a-zA-Z0-9_.-]{1,128}$/))
const recordId = z.optional(z.uuidv7())
const drawer = z.strictObject({ record: recordId })
const place = z.strictObject({
  spaceId: z.optional(id),
  projectId: z.optional(id),
  moduleId: z.optional(id),
  viewId: z.optional(id),
  recordId,
})
const empty = z.strictObject({})
export const validateDrawer = (value: unknown) => drawer.parse(value)
export const validPlace = (params: unknown) => place.safeParse(params).success
export const validateEmpty = (value: unknown) => empty.parse(value)

export function validAddress({
  pathname,
  search,
  hash,
}: ReturnType<typeof address>) {
  if (hash) return false
  const query = parseSearch(search)
  return /^\/s\/[^/]+\/p\/[^/]+\/[mv]\/[^/]+\/?$/.test(pathname)
    ? drawer.safeParse(query).success
    : Object.keys(query).length === 0
}

// An invitation is the address of the organization with its token in the fragment.
export function invitationToken({
  pathname,
  search,
  hash,
}: ReturnType<typeof address>) {
  const [entry, ...rest] = fragmentValues(hash)
  if (pathname !== '/' || search || !entry || rest.length) return
  const [name, token] = entry
  return name === 'password-setup' && token.trim() ? token : undefined
}

export class AssetLoadFailure extends Error {}
export function errorMessage(error: unknown) {
  if (error instanceof AssetLoadFailure) return 'loadFailure'
  if (
    error instanceof z.core.$ZodError ||
    (error instanceof Error && error.cause instanceof z.core.$ZodError)
  )
    return 'badLink'
  return 'failure'
}

export function reportError(error: unknown) {
  // Never serialize exceptions, route state, or the URL.
  logFailure(errorMessage(error))
}
