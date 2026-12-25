import { afterAll, afterEach, beforeAll, expect, it, vi } from 'vitest'
import { http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'
import { createTransport, HttpError, type Operation } from '@aster/transport'

const server = setupServer()
const origin = 'https://example.test'
beforeAll(() => {
  server.listen({ onUnhandledRequest: 'error' })
})
afterEach(() => {
  vi.unstubAllGlobals()
  server.resetHandlers()
})
afterAll(() => {
  server.close()
})

function fields(...keys: string[]) {
  return (body: unknown) =>
    body !== null &&
    typeof body === 'object' &&
    Object.keys(body).length === keys.length &&
    keys.every((key) => Object.hasOwn(body, key))
}
const write: Operation = {
  path: '/open/items',
  method: 'POST',
  browser: true,
  csrf: true,
  idempotency: true,
  timeoutMs: 2000,
  preconditions: ['submissionRevision', 'attempt'],
  conflicts: {
    stale_revision: 'diff',
    stale_query_cursor: 'rebuild',
    stale_record_plan_schedule_preview: 'repreview',
    cross_space_flow_prerequisite_unmet: 'blocked',
    idempotency_conflict: 'stop',
  },
  response: 'json',
  statuses: [200, 202],
  validateBody: fields('revision', 'attempt'),
  decode: (value) => {
    if (
      value === null ||
      typeof value !== 'object' ||
      !('result' in value) ||
      value.result !== 'ok'
    )
      throw new Error('INVALID_RESPONSE')
    return value.result
  },
}
const options = {
  idempotencyKey: 'once',
  body: { revision: 'opaque', attempt: 1 },
}
function client(operation = write, csrf = () => 'csrf') {
  return createTransport(new Map([['submit', operation]]), csrf)
}

it('sends to a path with an action and takes only a real signal', async () => {
  const send = vi.fn(() => Promise.resolve(Response.json({ result: 'ok' })))
  vi.stubGlobal('fetch', send)
  const request = client({ ...write, path: '/open/items/a:mark-all' })
  await request('submit', options)
  expect(send).toHaveBeenCalledWith('/open/items/a:mark-all', expect.anything())
  await expect(
    request('submit', { ...options, signal: { aborted: false } }),
  ).rejects.toThrow('TRANSPORT_SIGNAL')
  for (const path of ['/open/items:', '/open/items:a:b', '/open/items:a/b'])
    await expect(client({ ...write, path })('submit', options)).rejects.toThrow(
      'TRANSPORT_PATH',
    )
  expect(send).toHaveBeenCalledOnce()
})

it('fills each name of a path once and refuses anything else', async () => {
  const send = vi.fn(() => Promise.resolve(Response.json({ result: 'ok' })))
  vi.stubGlobal('fetch', send)
  const path = '/open/spaces/{spaceId}/items/{itemId}:restore'
  const request = client({ ...write, path })
  const params = { spaceId: 'film', itemId: 'shot.v2' }
  await request('submit', { ...options, params })
  expect(send).toHaveBeenCalledWith(
    '/open/spaces/film/items/shot.v2:restore',
    expect.anything(),
  )
  const refused: Record<string, string>[] = [
    {},
    { spaceId: 'film' },
    { ...params, viewId: 'mine' },
    { ...params, itemId: '..' },
    { ...params, itemId: 'a/b' },
    { ...params, itemId: '' },
  ]
  for (const wrong of refused)
    await expect(
      request('submit', { ...options, params: wrong }),
    ).rejects.toThrow('TRANSPORT_PATH')
  expect(send).toHaveBeenCalledOnce()
  const same = client({ ...write, path: '/open/{id}/copies/{id}' })
  await same('submit', { ...options, params: { id: 'a' } })
  expect(send).toHaveBeenLastCalledWith('/open/a/copies/a', expect.anything())
})

it('denies unregistered operations, invalid paths and missing write guards before dispatch', async () => {
  const send = vi.fn()
  vi.stubGlobal('fetch', send)
  await expect(client()('unknown')).rejects.toThrow('TRANSPORT_DENIED')
  await expect(
    client({ ...write, browser: false })('submit', options),
  ).rejects.toThrow('TRANSPORT_DENIED')
  for (const path of [
    '//example.test/open/items',
    '/open/../x',
    '/open/%2e%2e/x',
    '/other',
    '/open/x?ticket=y',
  ]) {
    await expect(client({ ...write, path })('submit', options)).rejects.toThrow(
      'TRANSPORT_PATH',
    )
  }
  await expect(client(write, () => '')('submit', options)).rejects.toThrow(
    'TRANSPORT_CSRF',
  )
  await expect(client()('submit', { body: options.body })).rejects.toThrow(
    'TRANSPORT_KEY',
  )
  await expect(
    client()('submit', { ...options, body: { attempt: 1 } }),
  ).rejects.toThrow('TRANSPORT_PRECONDITION')
  await expect(
    client()('submit', {
      ...options,
      body: { revision: 'opaque', attempt: false },
    }),
  ).rejects.toThrow('TRANSPORT_PRECONDITION')
  await expect(
    client({ ...write, timeoutMs: 0 })('submit', options),
  ).rejects.toThrow('TRANSPORT_TIMEOUT')
  await expect(
    client({ ...write, method: 'GET' })('submit', options),
  ).rejects.toThrow('TRANSPORT_BODY')
  expect(send).not.toHaveBeenCalled()
})

it('binds each header and the body to a single read before user callbacks', async () => {
  const send = vi.fn((_path: string, _init: RequestInit) =>
    Response.json({ result: 'ok' }),
  )
  vi.stubGlobal('fetch', send)
  for (const idempotencyKey of ['', ' ', ' key ', 'key\nother']) {
    await expect(
      client()('submit', { ...options, idempotencyKey }),
    ).rejects.toThrow('TRANSPORT_KEY')
    await expect(
      client(write, () => idempotencyKey)('submit', options),
    ).rejects.toThrow('TRANSPORT_CSRF')
  }
  expect(send).not.toHaveBeenCalled()
  const key = vi.fn(() => 'changed').mockReturnValueOnce('once')
  const body = vi.fn(() => options.body)
  await client()('submit', {
    get idempotencyKey(): string {
      return key()
    },
    get body() {
      return body()
    },
  })
  expect(key).toHaveBeenCalledOnce()
  expect(body).toHaveBeenCalledOnce()
  const mutable: { idempotencyKey?: string; body: Record<string, unknown> } = {
    ...options,
    body: {
      toJSON() {
        delete mutable.idempotencyKey
        return options.body
      },
    },
  }
  await client()('submit', mutable)
  mutable.idempotencyKey = 'once'
  mutable.body = options.body
  await client(write, () => {
    mutable.idempotencyKey = 'different'
    return 'csrf'
  })('submit', mutable)
  expect(send).toHaveBeenCalledTimes(3)
  for (const [, init] of send.mock.calls) {
    const headers = new Headers(init.headers)
    expect(headers.get('Idempotency-Key')).toBe('once')
    expect(headers.get('X-CSRF-Token')).toBe('csrf')
    expect(init.body).toBe(JSON.stringify(options.body))
  }
})

it('sends only the query that the operation names', async () => {
  const send = vi.fn((_path: string) =>
    Promise.resolve(Response.json({ result: 'ok' })),
  )
  vi.stubGlobal('fetch', send)
  const list = client({
    ...write,
    method: 'GET',
    csrf: false,
    idempotency: false,
    preconditions: [],
    query: ['cursor'],
    validateBody: (body) => body === undefined,
  })
  await list('submit', { query: { cursor: 'a+b&c' } })
  await list('submit')
  expect(send.mock.calls.map(([path]) => path)).toEqual([
    '/open/items?cursor=a%2Bb%26c',
    '/open/items',
  ])
  await expect(list('submit', { query: { limit: '9' } })).rejects.toThrow(
    'TRANSPORT_QUERY',
  )
})

it('counts the revision of a comment and never takes one as text', async () => {
  const send = vi.fn(() => Promise.resolve(Response.json({ result: 'ok' })))
  vi.stubGlobal('fetch', send)
  const update = client({
    ...write,
    idempotency: false,
    preconditions: ['commentRevision'],
    validateBody: fields('revision'),
  })
  await update('submit', { body: { revision: 3 } })
  expect(send).toHaveBeenCalledOnce()
  for (const revision of ['3', 0, 1.5])
    await expect(update('submit', { body: { revision } })).rejects.toThrow(
      'TRANSPORT_PRECONDITION',
    )
})

it('takes the draft that nobody has saved yet as version 0', async () => {
  const send = vi.fn(() => Promise.resolve(Response.json({ result: 'ok' })))
  vi.stubGlobal('fetch', send)
  const save = client({
    ...write,
    idempotency: false,
    preconditions: ['draftRevision', 'baseProjectRevision'],
    validateBody: fields('revision', 'baseProjectRevision'),
  })
  await save('submit', { body: { revision: 0, baseProjectRevision: 3 } })
  expect(send).toHaveBeenCalledOnce()
  for (const body of [
    { revision: -1, baseProjectRevision: 3 },
    { revision: 1, baseProjectRevision: 0 },
    { revision: 1 },
  ])
    await expect(save('submit', { body })).rejects.toThrow(
      'TRANSPORT_PRECONDITION',
    )
})

it('owns the operation, its conditions and dispatch table before serialization', async () => {
  const send = vi.fn(() => Response.json({ result: 'ok' }))
  vi.stubGlobal('fetch', send)
  const preconditions: 'attempt'[] = ['attempt']
  const operation = {
    ...write,
    preconditions,
    validateBody: (body: unknown) => fields()(body) || fields('attempt')(body),
  }
  const registry = new Map([['submit', operation]])
  const request = createTransport(registry, () => 'csrf')
  await expect(request('submit', { ...options, body: {} })).rejects.toThrow(
    'TRANSPORT_PRECONDITION',
  )
  await expect(
    request('submit', {
      ...options,
      body: {
        toJSON() {
          preconditions.length = 0
          return {}
        },
      },
    }),
  ).rejects.toThrow('TRANSPORT_PRECONDITION')
  expect(send).not.toHaveBeenCalled()
  operation.browser = false
  registry.clear()
  await expect(
    request('submit', { ...options, body: { attempt: 1 } }),
  ).resolves.toEqual({ state: 'confirmed', value: 'ok' })
  expect(send).toHaveBeenCalledOnce()
})

it('keeps success statuses and conflict actions stable while requests are in flight', async () => {
  const statuses = [200]
  const conflicts: Record<string, 'stop' | 'diff'> = { stale_revision: 'stop' }
  const request = client({ ...write, statuses, conflicts })
  let release!: () => void
  const gate = new Promise<void>((resolve) => {
    release = resolve
  })
  const send = vi
    .fn()
    .mockReturnValueOnce(
      gate.then(() => Response.json({ result: 'ok' }, { status: 201 })),
    )
    .mockReturnValueOnce(
      gate.then(() =>
        Response.json(
          { code: 'stale_revision', message: 'Conflict' },
          { status: 409 },
        ),
      ),
    )
  vi.stubGlobal('fetch', send)
  const success = request('submit', options)
  const conflict = request('submit', options)
  expect(send).toHaveBeenCalledTimes(2)
  statuses.push(201)
  conflicts.stale_revision = 'diff'
  release()
  await Promise.all([
    expect(success).rejects.toThrow('TRANSPORT_STATUS'),
    expect(conflict).rejects.toMatchObject({
      kind: 'http',
      status: 409,
      code: 'stale_revision',
      recovery: 'stop',
    }),
  ])
})

it('checks the scoped update wire key and the configuration revision separately', async () => {
  const send = vi.fn().mockResolvedValueOnce(Response.json({ result: 'ok' }))
  vi.stubGlobal('fetch', send)
  const update = client({
    ...write,
    idempotency: false,
    preconditions: ['workItemRevision', 'expectedConfigRevision'],
    validateBody: fields('revision', 'expectedConfigRevision'),
  })
  for (const body of [
    { workItemRevision: 'opaque', expectedConfigRevision: 1 },
    { revision: ' ', expectedConfigRevision: 1 },
    { revision: [], expectedConfigRevision: 1 },
    { revision: 'opaque', expectedConfigRevision: 0 },
  ]) {
    await expect(update('submit', { body })).rejects.toThrow(
      'TRANSPORT_PRECONDITION',
    )
  }
  await expect(
    update('submit', {
      body: { revision: 'opaque', expectedConfigRevision: 1 },
    }),
  ).resolves.toEqual({ state: 'confirmed', value: 'ok' })
  expect(send).toHaveBeenCalledOnce()
})

it('validates the exact serialized create payload before dispatch', async () => {
  const send = vi.fn().mockResolvedValueOnce(Response.json({ result: 'ok' }))
  vi.stubGlobal('fetch', send)
  const create = client({
    ...write,
    preconditions: [],
    validateBody: (body) =>
      fields('title')(body) &&
      body !== null &&
      typeof body === 'object' &&
      'title' in body &&
      typeof body.title === 'string',
  })
  for (const body of [
    { revision: 'old', attempt: 1 },
    { title: 'New', expectedConfigRevision: 2 },
    { title: 'New', submissionRevision: 'old' },
    { title: 'New', idempotencyKey: 'second' },
    { toJSON: () => ({ title: 'New', attempt: 1 }) },
  ]) {
    await expect(create('submit', { ...options, body })).rejects.toThrow(
      'TRANSPORT_PRECONDITION',
    )
  }
  for (const body of [
    { title: 'New', unexpected: 1 },
    { title: 1 },
    { title: undefined },
  ]) {
    await expect(create('submit', { ...options, body })).rejects.toThrow(
      'TRANSPORT_BODY',
    )
  }
  await expect(
    client()('submit', {
      ...options,
      body: { ...options.body, toJSON: () => ({ attempt: 1 }) },
    }),
  ).rejects.toThrow('TRANSPORT_PRECONDITION')
  expect(send).not.toHaveBeenCalled()
  const toJSON = vi.fn(() => ({ title: 'New' }))
  await expect(
    create('submit', { ...options, body: { toJSON } }),
  ).resolves.toEqual({ state: 'confirmed', value: 'ok' })
  expect(toJSON).toHaveBeenCalledOnce()
  expect(send).toHaveBeenCalledExactlyOnceWith(
    write.path,
    expect.objectContaining({ body: '{"title":"New"}' }),
  )
})

it('enforces exact status, media type and response bytes before decoding', async () => {
  const send = vi.fn()
  vi.stubGlobal('fetch', send)
  const decode = vi.fn((value: unknown) => value)
  const empty = client({
    ...write,
    response: 'empty',
    statuses: [200, 204],
    decode,
  })
  for (const response of [
    new Response('<html>offline</html>', {
      headers: { 'Content-Type': 'text/html' },
    }),
    new Response('<html>offline</html>', {
      headers: { 'Content-Type': 'application/json' },
    }),
    new Response(new Uint8Array([32])),
  ]) {
    send.mockResolvedValueOnce(response)
    await expect(empty('submit', options)).rejects.toThrow('TRANSPORT_EMPTY')
  }
  expect(decode).not.toHaveBeenCalled()
  send.mockResolvedValueOnce(new Response(null, { status: 204 }))
  await expect(empty('submit', options)).resolves.toEqual({
    state: 'confirmed',
    value: undefined,
  })
  expect(decode).toHaveBeenCalledOnce()
  send.mockResolvedValueOnce(Response.json({ result: 'ok' }, { status: 206 }))
  await expect(client()('submit', options)).rejects.toThrow('TRANSPORT_STATUS')
  for (const status of [200, 409]) {
    for (const media of ['text/html', 'application/json-other']) {
      send.mockResolvedValueOnce(
        new Response('{"result":"ok"}', {
          status,
          headers: { 'Content-Type': media },
        }),
      )
      await expect(client()('submit', options)).rejects.toThrow(
        'TRANSPORT_MEDIA',
      )
    }
    send.mockResolvedValueOnce(
      new Response('<html>offline</html>', {
        status,
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
      }),
    )
    await expect(client()('submit', options)).rejects.toThrow('TRANSPORT_JSON')
  }
})

it('sends the same-origin policy, CSRF, payload and key through MSW without treating acceptance as completion', async () => {
  const dispatch = globalThis.fetch
  const send = vi.fn((path: string, init: RequestInit) =>
    dispatch(new URL(path, origin), init),
  )
  vi.stubGlobal('fetch', send)
  server.use(
    http.post(origin + write.path, async ({ request }) => {
      const matches =
        request.headers.get('X-CSRF-Token') === 'csrf' &&
        request.headers.get('Idempotency-Key') === options.idempotencyKey &&
        JSON.stringify(await request.json()) === JSON.stringify(options.body)
      return HttpResponse.json(
        { result: matches ? 'ok' : 'error' },
        { status: 202 },
      )
    }),
  )
  const result = await client()('submit', options)
  expect(result).toEqual({ state: 'accepted', value: 'ok' })
  expect(send).toHaveBeenCalledExactlyOnceWith(
    '/open/items',
    expect.objectContaining({
      mode: 'same-origin',
      credentials: 'same-origin',
      redirect: 'error',
      cache: 'no-store',
    }),
  )
})

it('does not retry conflicts and rejects unexpected payloads', async () => {
  const send = vi.fn()
  vi.stubGlobal('fetch', send)
  for (const [code, recovery] of Object.entries(write.conflicts)) {
    send.mockResolvedValueOnce(
      Response.json({ code, message: 'Conflict' }, { status: 409 }),
    )
    await expect(client()('submit', options)).rejects.toMatchObject({
      kind: 'http',
      status: 409,
      code,
      recovery,
    })
  }
  send.mockResolvedValueOnce(Response.json({ result: 'unknown' }))
  await expect(client()('submit', options)).rejects.toThrow('INVALID_RESPONSE')
  send.mockResolvedValueOnce(Response.json({ result: 'ok', extra: 'stripped' }))
  await expect(client()('submit', options)).resolves.toEqual({
    state: 'confirmed',
    value: 'ok',
  })
  expect(send).toHaveBeenCalledTimes(Object.keys(write.conflicts).length + 2)
})

it('keeps only support metadata and permits recovery only for registered conflicts', async () => {
  const send = vi.fn()
  vi.stubGlobal('fetch', send)
  for (const [status, code, recovery] of [
    [503, 'unavailable', null],
    [503, 'stale_revision', null],
    [409, 'unknown', null],
    [409, 'constructor', null],
    [409, 'stale_revision', 'diff'],
  ] as const) {
    const requestId = 'req'
    send.mockResolvedValueOnce(
      Response.json(
        {
          code,
          message: 'private',
          requestId,
          details: { source: 'split' },
          extra: true,
        },
        { status },
      ),
    )
    const result = await client()('submit', options).catch(
      (error: unknown) => error,
    )
    expect(result).toBeInstanceOf(HttpError)
    expect(result).toMatchObject({
      kind: 'http',
      status,
      code,
      requestId,
      recovery,
    })
    expect(result).not.toHaveProperty('extra')
    expect(result).not.toHaveProperty('details')
    expect(String(result)).not.toContain('private')
  }
  expect(send).toHaveBeenCalledTimes(5)
})

it('validates known error fields regardless of HTTP status', async () => {
  const send = vi.fn()
  vi.stubGlobal('fetch', send)
  for (const status of [409, 503]) {
    const error = { code: 'stale_revision', message: 'Conflict' }
    for (const invalid of [
      { code: 1 },
      { message: undefined },
      { message: false },
      { requestId: 3 },
      { details: [] },
      { details: null },
    ]) {
      send.mockResolvedValueOnce(
        Response.json({ ...error, ...invalid }, { status }),
      )
      await expect(client()('submit', options)).rejects.toThrow(
        'TRANSPORT_ERROR',
      )
    }
  }
  send.mockResolvedValueOnce(
    Response.json(
      { code: 'gateway_error', message: 'Gateway error' },
      { status: 502 },
    ),
  )
  await expect(client()('submit', options)).rejects.toThrow(
    'TRANSPORT_HTTP_502',
  )
})

it('propagates both caller cancellation and the operation deadline', async () => {
  const send = vi.fn(
    (_path: string, init: { signal: AbortSignal }) =>
      new Promise<Response>((_resolve, reject) => {
        init.signal.addEventListener(
          'abort',
          () => {
            const reason: unknown = init.signal.reason
            reject(
              reason instanceof Error
                ? reason
                : new Error('Invalid abort reason'),
            )
          },
          { once: true },
        )
      }),
  )
  vi.stubGlobal('fetch', send)
  const controller = new AbortController()
  const pending = client()('submit', { ...options, signal: controller.signal })
  controller.abort()
  await expect(pending).rejects.toMatchObject({ name: 'AbortError' })
  await expect(
    client({ ...write, timeoutMs: 10 })('submit', options),
  ).rejects.toMatchObject({ name: 'TimeoutError' })
})
