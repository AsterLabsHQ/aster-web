import * as z from 'zod/mini'
import { createTransport, type Cancellation, type Token } from './index'
import {
  common,
  id,
  json,
  moment,
  nothing,
  positiveRevision,
  read,
  send,
  type Body,
  type Registry,
  type Schemas,
} from './operations'

const spaceRecycleBinEntry: z.ZodMiniType<Schemas['SpaceRecycleBinEntry']> =
  z.object({
    id,
    name: z.string(),
    revision: positiveRevision,
    deletedAt: z.exactOptional(moment),
    deletedByMemberId: z.exactOptional(id),
  })
const spaceRecycleBinPage: z.ZodMiniType<Schemas['SpaceRecycleBinPage']> =
  z.object({
    items: z.array(spaceRecycleBinEntry),
    nextCursor: z.exactOptional(z.string().check(z.minLength(1))),
  })
const projectRecycleBinEntry: z.ZodMiniType<Schemas['ProjectRecycleBinEntry']> =
  z.object({
    id,
    spaceId: id,
    name: z.string(),
    revision: positiveRevision,
    deletedAt: z.exactOptional(moment),
    deletedByMemberId: z.exactOptional(id),
  })
const projectRecycleBinPage: z.ZodMiniType<Schemas['ProjectRecycleBinPage']> =
  z.object({
    items: z.array(projectRecycleBinEntry),
    nextCursor: z.exactOptional(z.string().check(z.minLength(1))),
  })
const recycleSpaceInput: z.ZodMiniType<Body<'recycleSpace'>> = z.strictObject({
  revision: positiveRevision,
  confirmName: z.string().check(z.minLength(1), z.maxLength(120)),
})
const restoreRecycleBinInput: z.ZodMiniType<
  Body<'restoreSpaceFromRecycleBin'>
> = z.strictObject({
  revision: positiveRevision,
})

const registry: Registry = [
  ['getSpaceLifecycle', read('/open/v1/spaces/{spaceId}/lifecycle')],
  [
    'recycleSpace',
    {
      ...send('POST', '/open/v1/spaces/{spaceId}:recycle', recycleSpaceInput),
      preconditions: ['lifecycleRevision'],
    },
  ],
  [
    'listSpaceRecycleBin',
    { ...read('/open/v1/spaces/recycle-bin'), query: ['cursor', 'limit'] },
  ],
  [
    'restoreSpaceFromRecycleBin',
    {
      ...send(
        'POST',
        '/open/v1/spaces/recycle-bin/{spaceId}:restore',
        restoreRecycleBinInput,
      ),
      preconditions: ['lifecycleRevision'],
    },
  ],
  ['getProjectLifecycle', read('/open/v1/projects/{projectId}/lifecycle')],
  [
    'deleteProject',
    {
      ...common,
      ...json,
      method: 'DELETE',
      path: '/open/v1/projects/{projectId}',
      query: ['revision'],
      csrf: true,
      validateBody: nothing,
    },
  ],
  [
    'listProjectRecycleBin',
    { ...read('/open/v1/projects/recycle-bin'), query: ['cursor', 'limit'] },
  ],
  [
    'restoreProjectFromRecycleBin',
    {
      ...send(
        'POST',
        '/open/v1/projects/recycle-bin/{projectId}:restore',
        restoreRecycleBinInput,
      ),
      preconditions: ['lifecycleRevision'],
    },
  ],
]

export function connectRecycleBin(token: Token) {
  const request = createTransport(registry, token)
  return {
    readSpaceLifecycle: async (spaceId: string, signal?: Cancellation) => {
      const { value } = await request('getSpaceLifecycle', {
        params: { spaceId },
        ...(signal && { signal }),
      })
      return spaceRecycleBinEntry.parse(value)
    },
    recycleSpace: async (spaceId: string, body: Body<'recycleSpace'>) => {
      const { value } = await request('recycleSpace', {
        params: { spaceId },
        body,
      })
      return spaceRecycleBinEntry.parse(value)
    },
    listSpaceRecycleBin: async (
      { cursor, limit }: { cursor?: string; limit?: number },
      signal: Cancellation,
    ) => {
      const { value } = await request('listSpaceRecycleBin', {
        query: {
          ...(limit !== undefined && { limit: String(limit) }),
          ...(cursor !== undefined && { cursor }),
        },
        signal,
      })
      return spaceRecycleBinPage.parse(value)
    },
    restoreSpaceFromRecycleBin: async (
      spaceId: string,
      body: Body<'restoreSpaceFromRecycleBin'>,
    ) => {
      const { value } = await request('restoreSpaceFromRecycleBin', {
        params: { spaceId },
        body,
      })
      return spaceRecycleBinEntry.parse(value)
    },
    readProjectLifecycle: async (projectId: string, signal?: Cancellation) => {
      const { value } = await request('getProjectLifecycle', {
        params: { projectId },
        ...(signal && { signal }),
      })
      return projectRecycleBinEntry.parse(value)
    },
    deleteProject: async (projectId: string, revision: number) => {
      const valid = positiveRevision.parse(revision)
      const { value } = await request('deleteProject', {
        params: { projectId },
        query: { revision: String(valid) },
      })
      return projectRecycleBinEntry.parse(value)
    },
    listProjectRecycleBin: async (
      { cursor, limit }: { cursor?: string; limit?: number },
      signal: Cancellation,
    ) => {
      const { value } = await request('listProjectRecycleBin', {
        query: {
          ...(limit !== undefined && { limit: String(limit) }),
          ...(cursor !== undefined && { cursor }),
        },
        signal,
      })
      return projectRecycleBinPage.parse(value)
    },
    restoreProjectFromRecycleBin: async (
      projectId: string,
      body: Body<'restoreProjectFromRecycleBin'>,
    ) => {
      const { value } = await request('restoreProjectFromRecycleBin', {
        params: { projectId },
        body,
      })
      return projectRecycleBinEntry.parse(value)
    },
  }
}
