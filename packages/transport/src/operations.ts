import * as z from 'zod/mini'
import type { components, operations } from './contract'
import type { Operation } from './index'

export type Schemas = components['schemas']
export type Input<Value> = { readonly [Key in keyof Value]: Input<Value[Key]> }
export type Query<Id extends keyof operations> = operations[Id] extends {
  parameters: { query?: infer Parameters }
}
  ? NonNullable<Parameters>
  : never
export type Body<Id extends keyof operations> = operations[Id] extends {
  requestBody: { content: { 'application/json': infer Json } }
}
  ? Json
  : never
export const id = z.string().check(z.regex(/^[a-zA-Z0-9_.-]{1,128}$/))
export const moment = z.iso.datetime({ offset: true })
export const signedAddress = {
  url: z.url({ protocol: /^https?$/ }),
  headers: z.exactOptional(z.record(z.string(), z.string())),
}
export const fileSHA256 = z.string().check(z.regex(/^[0-9a-f]{64}$/))
// Display-only classifications can grow independently of the calls we send.
export const displayKind = z.string().check(z.minLength(1))
export const positiveRevision = z.int().check(z.positive())
export const spaceIconKey = z.enum([
  '',
  'building',
  'code',
  'film',
  'layers',
  'rocket',
  'shapes',
])
export const project: z.ZodMiniType<
  Pick<Schemas['Project'], 'id' | 'name' | 'spaceId'>
> = z.object({ id, name: z.string(), spaceId: id })
export const projectRole = z.enum(['admin', 'editor', 'viewer'])
export const spaceRole = z.enum(['admin', 'member'])
export const moduleIcons = [
  'layers',
  'list',
  'board',
  'box',
  'bookmark',
  'clipboard',
] as const
const member = {
  id,
  name: z.string(),
  kind: displayKind,
  disabled: z.boolean(),
}
type Membership<T> = Omit<T, 'kind'> & { kind: string }
export const projectMember: z.ZodMiniType<
  Membership<Schemas['ProjectMember']>
> = z.object({
  ...member,
  role: projectRole,
})
export const spaceMember: z.ZodMiniType<Membership<Schemas['SpaceMember']>> =
  z.object({
    ...member,
    role: spaceRole,
  })
export const recordId = z.uuidv7()
export const unreadCount = z.int().check(z.nonnegative())
export const placeName = z
  .string()
  .check(z.trim(), z.minLength(1), z.maxLength(120))
export const common = {
  browser: true,
  csrf: false,
  timeoutMs: 15_000,
  idempotency: false,
  preconditions: [],
  conflicts: {},
} as const
export const nothing = (body: unknown) => body === undefined
export const accepts = (schema: z.ZodMiniType) => (body: unknown) =>
  schema.safeParse(body).success
// Each call below reads the value with the schema of its answer.
export const json = {
  response: 'json',
  statuses: [200],
  decode: (value: unknown) => value,
} as const
export const empty = {
  response: 'empty',
  statuses: [204],
  decode: () => undefined,
} as const
export const read = (path: string): Operation => ({
  ...common,
  ...json,
  method: 'GET',
  path,
  validateBody: nothing,
})
export const send = (
  method: 'POST' | 'PATCH' | 'PUT',
  path: string,
  schema: z.ZodMiniType,
): Operation => ({
  ...common,
  ...json,
  method,
  path,
  csrf: true,
  validateBody: accepts(schema),
})
export const remove = (path: string): Operation => ({
  ...common,
  ...empty,
  method: 'DELETE',
  path,
  csrf: true,
  validateBody: nothing,
})
export const inbox = '/open/v1/me/notifications'

// The operations of one part of the app.
export type Registry = readonly (readonly [keyof operations, Operation])[]
