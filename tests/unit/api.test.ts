import { readFileSync } from 'node:fs'
import { afterEach, expect, it, vi } from 'vitest'
import { createApi } from '@aster/transport/api'
import { invitation, member as session } from '../browser/session'

type Schema = {
  $ref?: string
  required?: string[]
  properties?: Record<string, Schema>
}
type Described = {
  operationId: string
  parameters?: { name: string; in: string }[]
  requestBody?: { content: { 'application/json': { schema: Schema } } }
  responses: Record<string, { content?: unknown }>
}
const { paths } = JSON.parse(
  readFileSync('packages/transport/contract/openapi.json', 'utf8'),
) as { paths: Record<string, Record<string, Described>> }
const operations = new Map(
  Object.entries(paths).flatMap(([path, item]) =>
    Object.entries(item).map(
      ([method, operation]) =>
        [
          operation.operationId,
          { path, method: method.toUpperCase(), operation },
        ] as const,
    ),
  ),
)

const { signal } = new AbortController()

afterEach(() => {
  vi.unstubAllGlobals()
})
// Answers the way the contract describes the success of each operation.
function serve() {
  const seen: string[] = []
  vi.stubGlobal('fetch', (path: string, init: RequestInit) => {
    const found = [...operations].find(
      ([, item]) => item.path === path && item.method === init.method,
    )
    if (!found) throw Error('Not in the contract: ' + path)
    const [id, { operation }] = found
    const headers = new Headers(init.headers)
    const schema = operation.requestBody?.content['application/json'].schema
    const body =
      typeof init.body === 'string'
        ? (JSON.parse(init.body) as Record<string, unknown>)
        : undefined
    expect(Object.keys(body ?? {}).sort(), id).toEqual(
      (schema?.required ?? []).toSorted(),
    )
    expect(headers.has('X-CSRF-Token'), id).toBe(
      operation.parameters?.some((p) => p.name === 'X-CSRF-Token') === true,
    )
    seen.push(id)
    return Promise.resolve(
      operation.responses['204']
        ? new Response(null, { status: 204 })
        : Response.json(id === 'getMemberSession' ? session : invitation),
    )
  })
  return seen
}

it('sends every listed operation as the contract describes it', async () => {
  const seen = serve()
  const api = createApi()
  await api.signIn({ login: 'maya.patel', password: ' a b ' })
  expect(await api.readSession(signal)).toEqual({
    tenantId: 'north',
    memberId: 'maya',
  })
  expect(await api.inspectInvitation({ token: 'secret' }, signal)).toEqual(
    invitation,
  )
  await api.setPassword({ token: 'secret', password: 'correct horse' })
  await api.signOut()
  expect(seen.toSorted()).toEqual([...operations.keys()].sort())
})

it('forgets the token of a session that ended', async () => {
  serve()
  const api = createApi()
  await api.readSession(signal)
  vi.stubGlobal('fetch', () =>
    Promise.resolve(
      Response.json({ code: 'unauthenticated', message: '' }, { status: 401 }),
    ),
  )
  expect(await api.readSession(signal)).toBeNull()
  await expect(api.signOut()).rejects.toThrow('TRANSPORT_CSRF')
})

it('keeps the token of the newest reading', async () => {
  const answers: ((value: Response) => void)[] = []
  vi.stubGlobal(
    'fetch',
    () =>
      new Promise<Response>((resolve) => {
        answers.push(resolve)
      }),
  )
  const api = createApi()
  const older = new AbortController()
  const replaced = api.readSession(older.signal)
  older.abort()
  const current = api.readSession(signal)
  answers.at(1)?.(Response.json(session))
  expect(await current).toEqual({ tenantId: 'north', memberId: 'maya' })
  answers.at(0)?.(Response.json({ ...session, csrfToken: 'older' }))
  await expect(replaced).rejects.toThrow()
  serve()
  await api.signOut()
  await expect(api.signOut()).rejects.toThrow('TRANSPORT_CSRF')
})

it('refuses an answer that is not a session', async () => {
  const api = createApi()
  for (const value of [
    { ...session, memberId: '../x' },
    { ...session, csrfToken: ' ' },
    { tenantId: 'a' },
  ]) {
    vi.stubGlobal('fetch', () => Promise.resolve(Response.json(value)))
    await expect(api.readSession(signal)).rejects.toThrow()
  }
})
