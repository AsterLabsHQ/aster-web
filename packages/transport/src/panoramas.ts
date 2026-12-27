import * as z from 'zod/mini'
import { distinct, recordRevision } from './fields'
import { createTransport, type Cancellation, type Token } from './index'
import {
  id,
  moment,
  read,
  remove,
  send,
  type Body,
  type Input,
  type Query,
  type Registry,
  type Schemas,
} from './operations'
import { access, changeAccess, membership } from './panorama-access'
import { pageLimit, panoramaPage, panoramaQuery } from './panorama-query'
import { create, edit, view, visibility } from './panorama-settings'
import { groupSummary } from './project-groups'

const views = z.object({
  items: z
    .array(view)
    .check(z.refine((items) => distinct(items.map((one) => one.id)))),
})
const groups = z.object({
  items: z
    .array(groupSummary)
    .check(z.refine((items) => distinct(items.map((one) => one.id)))),
})
const binCursor = z.string().check(z.minLength(1), z.maxLength(512))
const binRequest = z.strictObject({
  cursor: z.exactOptional(binCursor),
  limit: z.exactOptional(pageLimit),
})
const binPage: z.ZodMiniType<Schemas['PanoramaViewRecycleBinPage']> =
  z.strictObject({
    items: z
      .array(
        z.strictObject({
          id,
          name: z.string(),
          visibility,
          revision: recordRevision,
          deletedAt: moment,
          deletedByMemberId: z.exactOptional(id),
        }),
      )
      .check(z.maxLength(100)),
    nextCursor: z.exactOptional(binCursor),
  })
const restore: z.ZodMiniType<Body<'restorePanoramaViewFromRecycleBin'>> =
  z.strictObject({ revision: recordRevision })

const collection = '/open/v1/panorama-views'
const one = collection + '/{viewId}'
const bin = '/open/v1/spaces/{spaceId}/panorama-view-recycle-bin'
const conflicts = { stale_panorama_view_revision: 'diff' } as const
const guarded = { preconditions: ['viewRevision'], conflicts } as const
const registry: Registry = [
  ['listPanoramaViews', read(collection)],
  ['getPanoramaView', read(one)],
  [
    'createPanoramaView',
    { ...send('POST', collection, create), statuses: [201] },
  ],
  ['updatePanoramaView', { ...send('PUT', one, edit), ...guarded }],
  ['deletePanoramaView', { ...remove(one), query: ['revision'], conflicts }],
  [
    'queryPanoramaViewRecords',
    {
      ...send('POST', one + '/records:query', panoramaQuery),
      conflicts: {
        stale_query_cursor: 'rebuild',
        panorama_view_source_unavailable: 'blocked',
        panorama_view_defaults_unavailable: 'blocked',
      },
    },
  ],
  [
    'updatePanoramaViewMembership',
    { ...send('PATCH', one + '/records', membership), ...guarded },
  ],
  ['getPanoramaViewAccess', read(one + '/access')],
  [
    'updatePanoramaViewAccess',
    { ...send('PUT', one + '/access', changeAccess), ...guarded },
  ],
  [
    'listSpacePermissionGroups',
    read('/open/v1/spaces/{spaceId}/permission-groups'),
  ],
  ['listPanoramaViewRecycleBin', { ...read(bin), query: ['limit', 'cursor'] }],
  [
    'restorePanoramaViewFromRecycleBin',
    { ...send('POST', bin + '/{viewId}:restore', restore), ...guarded },
  ],
]

function checkedView(value: unknown, viewId: string) {
  const item = view.parse(value)
  if (item.id !== viewId) throw new Error('VIEW_MISMATCH')
  return item
}

export function connectPanoramas(token: Token) {
  const request = createTransport(registry, token)
  return {
    listPanoramaViews: async (signal: Cancellation) => {
      const { value } = await request('listPanoramaViews', { signal })
      return views.parse(value).items
    },
    getPanoramaView: async (viewId: string, signal: Cancellation) => {
      const { value } = await request('getPanoramaView', {
        params: { viewId },
        signal,
      })
      return checkedView(value, viewId)
    },
    createPanoramaView: async (body: Input<z.output<typeof create>>) => {
      const { value } = await request('createPanoramaView', { body })
      const item = view.parse(value)
      if (item.spaceId !== body.spaceId || item.visibility !== body.visibility)
        throw new Error('VIEW_MISMATCH')
      return item
    },
    updatePanoramaView: async (
      viewId: string,
      body: Input<z.output<typeof edit>>,
    ) => {
      const { value } = await request('updatePanoramaView', {
        params: { viewId },
        body,
      })
      return checkedView(value, viewId)
    },
    deletePanoramaView: async (
      viewId: string,
      revision: string,
    ): Promise<undefined> => {
      if (!recordRevision.safeParse(revision).success)
        throw new Error('TRANSPORT_PRECONDITION')
      await request('deletePanoramaView', {
        params: { viewId },
        query: { revision },
      })
    },
    queryPanoramaViewRecords: async (
      viewId: string,
      body: Input<z.output<typeof panoramaQuery>>,
      signal: Cancellation,
    ) => {
      const { value } = await request('queryPanoramaViewRecords', {
        params: { viewId },
        body,
        signal,
      })
      return panoramaPage.parse(value)
    },
    updatePanoramaViewMembership: async (
      viewId: string,
      body: Input<Body<'updatePanoramaViewMembership'>>,
    ) => {
      const { value } = await request('updatePanoramaViewMembership', {
        params: { viewId },
        body,
      })
      return checkedView(value, viewId)
    },
    getPanoramaViewAccess: async (viewId: string, signal: Cancellation) => {
      const { value } = await request('getPanoramaViewAccess', {
        params: { viewId },
        signal,
      })
      return access.parse(value)
    },
    updatePanoramaViewAccess: async (
      viewId: string,
      body: Input<Body<'updatePanoramaViewAccess'>>,
    ) => {
      const { value } = await request('updatePanoramaViewAccess', {
        params: { viewId },
        body,
      })
      return access.parse(value)
    },
    listSpacePermissionGroups: async (
      spaceId: string,
      signal: Cancellation,
    ) => {
      const { value } = await request('listSpacePermissionGroups', {
        params: { spaceId },
        signal,
      })
      const { items } = groups.parse(value)
      if (
        items.some(
          (group) => group.spaceId !== undefined && group.spaceId !== spaceId,
        )
      )
        throw new Error('GROUP_SPACE_MISMATCH')
      return items
    },
    listPanoramaViewRecycleBin: async (
      spaceId: string,
      page: Query<'listPanoramaViewRecycleBin'>,
      signal: Cancellation,
    ) => {
      const { limit, cursor } = binRequest.parse(page)
      const { value } = await request('listPanoramaViewRecycleBin', {
        params: { spaceId },
        query: {
          ...(limit !== undefined && { limit: String(limit) }),
          ...(cursor !== undefined && { cursor }),
        },
        signal,
      })
      return binPage.parse(value)
    },
    restorePanoramaViewFromRecycleBin: async (
      spaceId: string,
      viewId: string,
      body: Body<'restorePanoramaViewFromRecycleBin'>,
    ) => {
      const { value } = await request('restorePanoramaViewFromRecycleBin', {
        params: { spaceId, viewId },
        body,
      })
      const item = checkedView(value, viewId)
      if (item.spaceId !== spaceId) throw new Error('VIEW_MISMATCH')
      return item
    },
  }
}
