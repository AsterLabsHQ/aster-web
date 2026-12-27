import * as z from 'zod/mini'
import {
  type address,
  fragmentValues,
  logFailure,
  parseSearch,
} from '@aster/platform/browser'

const id = z.string().check(z.regex(/^(?!\.+$)[a-zA-Z0-9_.-]{1,128}$/))
const recordId = z.optional(z.uuidv7())
const drawer = z.strictObject({
  record: recordId,
  all: z.optional(z.literal('1')),
})
const quickFilterIds = z.string().check(
  z.maxLength(1289),
  z.refine((text) => {
    const ids = text.split(',')
    return (
      ids.length <= 10 &&
      new Set(ids).size === ids.length &&
      ids.every((value) => id.safeParse(value).success)
    )
  }),
)
const saved = z.strictObject({
  record: recordId,
  quickFilterIds: z.optional(quickFilterIds),
})
const panorama = z
  .strictObject({
    project: z.optional(id),
    record: recordId,
  })
  .check(
    z.refine(
      ({ project, record }) =>
        (project === undefined) === (record === undefined),
    ),
  )
const place = z.strictObject({
  spaceId: z.optional(id),
  projectId: z.optional(id),
  moduleId: z.optional(id),
  viewId: z.optional(id),
  recordId,
  sprintId: recordId,
  boardId: z.optional(z.uuidv7().check(z.lowercase())),
})
const section = z.strictObject({ section: z.optional(id) })
const empty = z.strictObject({})
// The addresses that say more than which page they show.
const searches = [
  [/^\/views\/[^/]+\/?$/, panorama],
  [/^\/(?:settings|organization)\/?$/, section],
  [/^\/s\/[^/]+\/p\/[^/]+\/m\/[^/]+\/?$/, drawer],
  [/^\/s\/[^/]+\/p\/[^/]+\/v\/[^/]+\/?$/, saved],
  [/^\/s\/[^/]+\/p\/[^/]+\/settings\/?$/, section],
] as const

// A provider returns to the root with exactly one public result, never a return URL.
const provider = z.union([
  z.strictObject({ connection: z.literal('link') }),
  z.strictObject({ signInError: z.string().check(z.regex(/^[a-z_]{1,80}$/)) }),
])
export function providerReturn({
  pathname,
  search,
  hash,
}: ReturnType<typeof address>) {
  if (pathname !== '/' || hash || !search) return
  const result = provider.safeParse(parseSearch(search))
  if (result.success)
    return {
      error: 'signInError' in result.data ? result.data.signInError : undefined,
    }
}
export const validateDrawer = (value: unknown) => drawer.parse(value)
export const validatePanorama = (value: unknown) => panorama.parse(value)
export const validateView = (value: unknown) => saved.parse(value)
export const validateSection = (value: unknown) => section.parse(value)
export const validPlace = (params: unknown) => place.safeParse(params).success
export const validateEmpty = (value: unknown) => empty.parse(value)

export function validAddress({
  pathname,
  search,
  hash,
}: ReturnType<typeof address>) {
  if (hash) return false
  const query = parseSearch(search)
  const [, known] = searches.find(([path]) => path.test(pathname)) ?? []
  return (known ?? empty).safeParse(query).success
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

class BadSection extends Error {}
export const badSection = new BadSection()
export class AssetLoadFailure extends Error {}
export function errorMessage(error: unknown) {
  if (error instanceof AssetLoadFailure) return 'loadFailure'
  if (
    error instanceof BadSection ||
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
