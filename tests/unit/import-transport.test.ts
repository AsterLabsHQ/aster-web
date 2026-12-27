import { afterEach, expect, it, vi } from 'vitest'
import { createTransport, HttpError, type Operation } from '@aster/transport'
import { connectImport } from '@aster/transport/import'
import { encodeForm } from '../../packages/transport/src/form'
import { openImport } from '../../apps/web/src/server/import'
import { importAnswers, importId } from './import-requests'

afterEach(() => {
  vi.unstubAllGlobals()
})

it('sends only the validated form parts and lets fetch set the multipart boundary', async () => {
  const operation: Operation = {
    path: '/open/items',
    method: 'POST',
    browser: true,
    csrf: true,
    timeoutMs: 3000,
    encode: encodeForm,
    idempotency: false,
    preconditions: [],
    conflicts: {},
    statuses: [204],
    response: 'empty',
    decode: () => undefined,
    validateBody: (input) =>
      input !== null &&
      typeof input === 'object' &&
      Object.keys(input).length === 2 &&
      'file' in input &&
      input.file instanceof Blob &&
      'mode' in input &&
      input.mode === 'add',
  }
  const request = createTransport([['upload', operation]], () => 'csrf')
  const send = vi.fn(async (path: string, init: RequestInit) => {
    expect(new Headers(init.headers).has('Content-Type')).toBe(false)
    const received = new Request('https://example.test' + path, init)
    expect(received.headers.get('Content-Type')).toMatch(
      /^multipart\/form-data; boundary=/,
    )
    expect(received.headers.get('X-CSRF-Token')).toBe('csrf')
    const form = await received.formData()
    expect(form.get('mode')).toBe('add')
    const part = form.get('file')
    if (!(part instanceof File)) throw new Error('Missing file')
    expect(part.name).toBe('items.csv')
    expect(await part.text()).toBe('Title\nFirst')
    return new Response(null, { status: 204 })
  })
  vi.stubGlobal('fetch', send)
  const body = {
    mode: 'add',
    file: new File(['Title\nFirst'], 'items.csv', { type: 'text/csv' }),
  }
  await request('upload', { body })
  for (const invalid of [
    { ...body, mode: 'remove' },
    { ...body, other: 'x' },
    { ...body, file: {} },
    { ...body, file: 'x' },
  ])
    await expect(request('upload', { body: invalid })).rejects.toThrow(
      'TRANSPORT_BODY',
    )
  await expect(
    request('upload', { body: { ...body, revision: 'x' } }),
  ).rejects.toThrow('TRANSPORT_PRECONDITION')
  expect(send).toHaveBeenCalledOnce()
})

it('refuses malformed sessions, stale preconditions and unrelated media', async () => {
  const session: unknown = new Map(importAnswers).get('getRecordImport')
  if (typeof session !== 'object' || session === null)
    throw new Error('Missing sample')
  const send = vi.fn(() =>
    Promise.resolve(Response.json({ ...session, status: 'ready' })),
  )
  vi.stubGlobal('fetch', send)
  const api = connectImport(() => 'csrf')
  await expect(
    api.updateRecordImportMapping('apollo', importId, {
      expectedMappingRevision: 0,
      columns: [{ index: 0, ignored: true }],
    }),
  ).rejects.toThrow('TRANSPORT_PRECONDITION')
  expect(send).not.toHaveBeenCalled()
  await expect(
    api.getRecordImport('apollo', importId, new AbortController().signal),
  ).rejects.toThrow()
  await expect(
    api.downloadRecordImportErrors('apollo', importId),
  ).rejects.toThrow('TRANSPORT_MEDIA')
  send.mockResolvedValueOnce(
    Response.json({ code: 'forbidden', message: 'No access' }, { status: 403 }),
  )
  await expect(
    api.downloadRecordImportErrors('apollo', importId),
  ).rejects.toBeInstanceOf(HttpError)
})

it('distinguishes upload refusals, mapping conflicts and stale previews', async () => {
  const api = openImport(
    {
      token: () => 'csrf',
      guard: (answer) => answer,
      checkRights: () => Promise.resolve(),
    },
    () => undefined,
  )
  const send = vi.fn()
  vi.stubGlobal('fetch', send)
  function refuse(status: number, code: string) {
    send.mockResolvedValueOnce(
      Response.json({ code, message: 'Internal description' }, { status }),
    )
  }
  const upload = () =>
    api.create(
      'apollo',
      'story',
      'update',
      new File(['Name'], 'items.csv'),
      'csv',
    )
  for (const [status, reason] of [
    [403, 'forbidden'],
    [404, 'gone'],
    [410, 'expired'],
    [413, 'too_large'],
    [415, 'wrong_kind'],
  ] as const) {
    refuse(status, 'unknown')
    expect(await upload()).toBe(reason)
  }
  // The dialog has words for the code itself.
  for (const code of ['missing_identifier_column', 'invalid_import_file']) {
    refuse(400, code)
    expect(await upload()).toBe(code)
  }
  send.mockRejectedValueOnce(new Error('Offline'))
  expect(await upload()).toBe('connection')
  refuse(409, 'stale_revision')
  expect(
    await api.mapping('apollo', importId, 1, [{ index: 0, target: '__id' }]),
  ).toBe('stale_revision')
  refuse(409, 'stale_import_preview')
  expect(
    await api.apply('apollo', importId, 'a'.repeat(64), 'import-key'),
  ).toBe('stale_import_preview')
})
