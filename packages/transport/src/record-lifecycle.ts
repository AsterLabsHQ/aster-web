import * as z from 'zod/mini'
import { conflicts, distinct, lifecycleNote, recordRevision } from './fields'
import {
  createTransport,
  type Cancellation,
  type Operation,
  type Token,
} from './index'
import {
  displayKind,
  id,
  moment,
  positiveRevision,
  read,
  recordId,
  remove,
  send,
  type Body,
  type Registry,
  type Schemas,
} from './operations'
import {
  historyEntry,
  projectPath,
  record,
  recordPath,
  requestedRecord,
  type RecordParams,
} from './record-snapshot'
import { terminationReasons } from './termination-reasons'

// Published termination reasons come from the readable schema.
const schemaType = z.strictObject({
  id,
  key: id,
  name: z.string().check(z.minLength(1), z.maxLength(120)),
  isTask: z.boolean(),
  disabled: z.exactOptional(z.boolean()),
  workTimeTracking: z.exactOptional(displayKind),
  overallSchedule: z.exactOptional(z.object({})),
  visibility: z.enum(['project', 'participants']),
  fields: z.array(z.object({})).check(z.maxLength(80)),
  publicFilterFieldIds: z.exactOptional(z.array(id).check(z.refine(distinct))),
  workflows: z.array(z.object({})),
  defaultWorkflowId: z.exactOptional(id),
  workflowSelectionRules: z.exactOptional(z.array(z.object({}))),
  terminationReasons,
  sprint: z.exactOptional(z.object({})),
})
const recordSchema = z.strictObject({
  configRevision: positiveRevision,
  types: z.array(schemaType).check(
    z.maxLength(80),
    z.refine((types) => distinct(types.map(({ id }) => id))),
  ),
  relations: z.array(z.object({})).check(z.maxLength(150)),
})

const cursorValue = z.string().check(z.maxLength(512))
const followerCursor = cursorValue.check(z.minLength(1))
const followers: z.ZodMiniType<Schemas['RecordFollowerPage']> = z.strictObject({
  items: z
    .array(
      z.strictObject({ memberId: id, name: z.string(), followedAt: moment }),
    )
    .check(z.maxLength(100)),
  nextCursor: z.exactOptional(followerCursor),
})
const archived = z.object({
  items: z.array(z.extend(record, { archivedAt: moment })),
  nextCursor: z.exactOptional(cursorValue),
})
const recycled: z.ZodMiniType<Schemas['RecordRecycleBinEntry']> = z.object({
  id: recordId,
  typeId: id,
  title: z.string(),
  displayCode: z.exactOptional(z.string()),
  revision: recordRevision,
  deletedAt: moment,
  deletedByMemberId: z.exactOptional(id),
  archivedAt: z.exactOptional(moment),
})
const recycleBin: z.ZodMiniType<Schemas['RecordRecycleBinPage']> = z.object({
  items: z.array(recycled).check(z.maxLength(100)),
  nextCursor: z.exactOptional(cursorValue),
})

const archiveHistory = z.object({
  items: z.array(z.extend(historyEntry, { recordId })).check(z.maxLength(100)),
  nextCursor: z.exactOptional(cursorValue),
})
const archiveSearch: z.ZodMiniType<
  Pick<Body<'queryRecordHistory'>, 'recordIds' | 'eventTypes' | 'cursor'>
> = z.strictObject({
  recordIds: z
    .array(recordId)
    .check(z.minLength(1), z.maxLength(50), z.refine(distinct)),
  eventTypes: z.array(z.literal('work_item.archived')).check(z.length(1)),
  cursor: z.exactOptional(cursorValue),
})

const followerPath = recordPath + '/followers/{memberId}'
const binPath = projectPath + '/record-recycle-bin'

const revisionOnly: z.ZodMiniType<Body<'archiveRecord'>> = z.strictObject({
  revision: recordRevision,
})
const withNote: z.ZodMiniType<Body<'freezeRecord'>> = z.strictObject({
  revision: recordRevision,
  note: lifecycleNote,
})
const termination: z.ZodMiniType<Body<'terminateRecord'>> = z.strictObject({
  revision: recordRevision,
  note: lifecycleNote,
  reasonId: z.exactOptional(id),
})

function lifecycle(path: string, schema: z.ZodMiniType): Operation {
  return {
    ...send('POST', path, schema),
    preconditions: ['workItemRevision'],
    conflicts,
  }
}

function pageQuery(cursor: string | undefined, schema = cursorValue) {
  return cursor === undefined ? {} : { cursor: schema.parse(cursor) }
}

type ItemAction =
  | 'archiveRecord'
  | 'restoreRecord'
  | 'freezeRecord'
  | 'unfreezeRecord'
  | 'terminateRecord'
  | 'resumeRecord'

const registry: Registry = [
  ['getProjectRecordSchema', read(projectPath + '/record-schema')],
  ['followWorkItem', { ...remove(followerPath), method: 'PUT' }],
  ['unfollowWorkItem', remove(followerPath)],
  [
    'listRecordFollowers',
    { ...read(recordPath + '/followers'), query: ['cursor'] },
  ],
  ['archiveRecord', lifecycle(recordPath + ':archive', revisionOnly)],
  ['restoreRecord', lifecycle(recordPath + ':restore', revisionOnly)],
  ['freezeRecord', lifecycle(recordPath + ':freeze', withNote)],
  ['unfreezeRecord', lifecycle(recordPath + ':unfreeze', withNote)],
  ['terminateRecord', lifecycle(recordPath + ':terminate', termination)],
  ['resumeRecord', lifecycle(recordPath + ':resume', withNote)],
  ['deleteRecord', { ...remove(recordPath), query: ['revision'], conflicts }],
  [
    'listArchivedRecords',
    { ...read(projectPath + '/records/archived'), query: ['cursor'] },
  ],
  ['listRecordRecycleBin', { ...read(binPath), query: ['cursor'] }],
  [
    'restoreRecordFromRecycleBin',
    lifecycle(binPath + '/{recordId}:restore', revisionOnly),
  ],
  [
    'queryRecordHistory',
    send('POST', projectPath + '/records:query-history', archiveSearch),
  ],
]

export function connectLifecycle(token: Token) {
  const request = createTransport(registry, token)
  function changeState<Action extends ItemAction>(action: Action) {
    return async (params: RecordParams, body: Body<Action>) => {
      const { value } = await request(action, { params, body })
      return requestedRecord(params, value)
    }
  }
  return {
    getProjectRecordSchema: async (projectId: string, signal: Cancellation) => {
      const { value } = await request('getProjectRecordSchema', {
        params: { projectId },
        signal,
      })
      const { configRevision, types } = recordSchema.parse(value)
      return {
        configRevision,
        types: types.map(({ id, terminationReasons }) => ({
          id,
          ...(terminationReasons !== undefined && { terminationReasons }),
        })),
      }
    },
    followWorkItem: async (place: RecordParams): Promise<undefined> => {
      await request('followWorkItem', { params: { ...place, memberId: 'me' } })
    },
    unfollowWorkItem: async (place: RecordParams): Promise<undefined> => {
      await request('unfollowWorkItem', {
        params: { ...place, memberId: 'me' },
      })
    },
    listRecordFollowers: async (
      params: RecordParams,
      cursor: string | undefined,
      signal: Cancellation,
    ) => {
      const { value } = await request('listRecordFollowers', {
        params,
        query: pageQuery(cursor, followerCursor),
        signal,
      })
      return followers.parse(value)
    },
    archiveRecord: changeState('archiveRecord'),
    restoreRecord: changeState('restoreRecord'),
    freezeRecord: changeState('freezeRecord'),
    unfreezeRecord: changeState('unfreezeRecord'),
    terminateRecord: changeState('terminateRecord'),
    resumeRecord: changeState('resumeRecord'),
    deleteRecord: async (
      params: RecordParams,
      revision: string,
    ): Promise<undefined> => {
      await request('deleteRecord', {
        params,
        query: { revision: recordRevision.parse(revision) },
      })
    },
    listArchivedRecords: async (
      projectId: string,
      cursor: string | undefined,
      signal: Cancellation,
    ) => {
      const { value } = await request('listArchivedRecords', {
        params: { projectId },
        query: pageQuery(cursor),
        signal,
      })
      return archived.parse(value)
    },
    listRecordRecycleBin: async (
      projectId: string,
      cursor: string | undefined,
      signal: Cancellation,
    ) => {
      const { value } = await request('listRecordRecycleBin', {
        params: { projectId },
        query: pageQuery(cursor),
        signal,
      })
      return recycleBin.parse(value)
    },
    restoreRecordFromRecycleBin: async (
      params: RecordParams,
      body: Body<'restoreRecordFromRecycleBin'>,
    ) => {
      const { value } = await request('restoreRecordFromRecycleBin', {
        params,
        body,
      })
      const entry = recycled.parse(value)
      if (entry.id !== params.recordId) throw new Error('RECORD_ID')
      return entry
    },
    queryArchiveHistory: async (
      projectId: string,
      recordIds: readonly string[],
      cursor: string | undefined,
      signal: Cancellation,
    ) => {
      const { value } = await request('queryRecordHistory', {
        params: { projectId },
        body: {
          recordIds,
          eventTypes: ['work_item.archived'],
          ...(cursor !== undefined && { cursor }),
        },
        signal,
      })
      return archiveHistory.parse(value)
    },
  }
}
