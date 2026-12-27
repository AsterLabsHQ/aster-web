import { afterEach, expect, it, vi } from 'vitest'
import { openExport } from '../../apps/web/src/server/export'
import { member } from '../browser/session'
import { recordId } from '../browser/records'

const api = openExport(
  {
    token: () => member.csrfToken,
    guard: (answer) => answer,
    checkRights: () => Promise.resolve(),
  },
  () => undefined,
)
const options = {
  columns: ['__title'],
  format: 'xlsx',
  importable: false,
} as const
const input = {
  ...options,
  columns: [...options.columns],
  recordIds: [recordId],
}
afterEach(() => {
  vi.unstubAllGlobals()
})

it('sends the same saved view, quick filters and sort as the list without a window', async () => {
  const sent: unknown[] = []
  vi.stubGlobal('fetch', (_path: string, init: RequestInit) => {
    if (typeof init.body !== 'string') throw Error('NO_BODY')
    sent.push(JSON.parse(init.body) as unknown)
    return Promise.resolve(
      Response.json(
        { code: 'record_export_busy', message: 'hidden' },
        { status: 409 },
      ),
    )
  })
  const sorts = [{ property: 'manual', direction: 'asc' }] as const
  const query = {
    typeId: 'story',
    viewId: 'main',
    quickFilterIds: ['mine'],
    sorts: [...sorts],
    search: 'plan',
    filter: undefined,
  }
  expect(
    await api.create('apollo', { ...options, columns: ['__title'], query }),
  ).toBe('record_export_busy')
  expect(await api.create('apollo', input)).toBe('record_export_busy')
  expect(sent).toEqual([
    {
      ...options,
      query: {
        typeIds: ['story'],
        viewId: 'main',
        quickFilterIds: ['mine'],
        search: 'plan',
        fieldSorts: sorts,
      },
    },
    input,
  ])
})

it('requests a fresh link on each press and never follows a refused one', async () => {
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(
      Response.json(
        { code: 'record_export_outdated', message: 'hidden' },
        { status: 409 },
      ),
    )
    .mockResolvedValueOnce(
      Response.json({ code: 'not_found', message: 'hidden' }, { status: 404 }),
    )
    .mockRejectedValueOnce(new TypeError())
  vi.stubGlobal('fetch', fetch)
  expect(await api.download('apollo', recordId)).toBe('record_export_outdated')
  expect(await api.download('apollo', recordId)).toBe('gone')
  expect(await api.download('apollo', recordId)).toBe('connection')
  expect(fetch).toHaveBeenCalledTimes(3)
})
