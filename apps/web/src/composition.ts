import {
  Session,
  type Credentials,
  type Invitation,
  type InvitationFailure,
  type SignInFailure,
} from '@aster/identity'
import type { CancellationSignal } from '@aster/platform'
import { HttpError, loadConfig } from '@aster/transport'
import type { SpacesApi, Places } from '@aster/spaces'
import type {
  NewItemProps,
  RecordQuestion,
  RecordRefusal,
  RecordType,
  RecordsApi,
  WorkloadApi,
} from '@aster/work-items'
import { newKey } from '@aster/platform/browser'
import { createApi } from '@aster/transport/api'

function signInFailure(error: unknown): SignInFailure {
  if (!(error instanceof HttpError)) return 'failed'
  if (error.status === 401) return 'rejected'
  if (error.status === 429) return 'limited'
  return error.status === 403 && error.code === 'member_identity_not_bound'
    ? 'notMember'
    : 'failed'
}
function invitationFailure(error: unknown): InvitationFailure {
  if (!(error instanceof HttpError)) return 'failed'
  if (error.status === 404) return 'gone'
  return error.status === 429 ? 'limited' : 'failed'
}

// What a person can do in front of the product, and the way out of it.
function createAccess(api: ReturnType<typeof createApi>, session: Session) {
  // The server sets the session. Reading it back proves that the browser kept it.
  async function enter() {
    await session.verify()
    return session.read().state === 'authenticated'
  }
  let leaving: Promise<boolean> | undefined
  async function signOut() {
    try {
      await api.signOut()
    } catch (error) {
      const status = error instanceof HttpError ? error.status : undefined
      // Another tab signed in again. The next attempt has the token of that session.
      if (status === 403 && session.read().state === 'authenticated')
        await session.renew()
      if (status !== 401) return false
    }
    session.logout()
    return true
  }
  return {
    signIn: async (
      credentials: Credentials,
    ): Promise<SignInFailure | undefined> => {
      try {
        await api.signIn(credentials)
      } catch (error) {
        return signInFailure(error)
      }
      return (await enter()) ? undefined : 'failed'
    },
    openInvitation: async (
      token: string,
      signal: CancellationSignal,
    ): Promise<Invitation | InvitationFailure> => {
      try {
        const { tenantName, memberName, login } = await api.inspectInvitation(
          { token },
          signal,
        )
        return { organization: tenantName, name: memberName, login }
      } catch (error) {
        return invitationFailure(error)
      }
    },
    setPassword: async (
      token: string,
      password: string,
    ): Promise<InvitationFailure | undefined> => {
      try {
        await api.setPassword({ token, password })
      } catch (error) {
        return invitationFailure(error)
      }
      await enter()
      return
    },
    // `false`: the session is still open. Pressing twice asks once.
    signOut: () => {
      leaving ??= signOut().finally(() => {
        leaving = undefined
      })
      return leaving
    },
  }
}
export type Access = ReturnType<typeof createAccess>

// The session ended, or another person signed in. What is on the screen follows.
function createGuard(session: Session) {
  return async function guard<Value>(answer: Promise<Value>) {
    const { epoch } = session.read()
    try {
      return await answer
    } catch (error) {
      if (
        error instanceof HttpError &&
        error.status === 401 &&
        // A late answer says nothing about the session of the next person.
        session.read().epoch === epoch &&
        session.read().state === 'authenticated'
      )
        await session.renew()
      throw error
    }
  }
}
type Guard = ReturnType<typeof createGuard>

// `null`: it does not exist, or this person cannot see it.
async function orNull<Value>(answer: Promise<Value>) {
  try {
    return await answer
  } catch (error) {
    if (error instanceof HttpError && error.status === 404) return null
    throw error
  }
}

function createSpacesApi(
  api: ReturnType<typeof createApi>,
  guard: Guard,
): SpacesApi<RecordType> {
  return {
    listSpaces: (signal) => guard(api.listSpaces(signal)),
    listProjects: (signal) => guard(api.listProjects(signal)),
    readWorkspace: (projectId, signal) =>
      orNull(guard(api.readWorkspace(projectId, signal))),
  }
}

const incomplete = new Set([
  'required_field',
  'transition_required_field',
  'detail_form_required_field',
  'create_form_required_field',
  'create_form_required_role',
  'business_line_required',
])
// The reason of the server for one of several items.
function itemRefusal(code: string): RecordRefusal {
  if (incomplete.has(code)) return 'incomplete'
  switch (code) {
    case 'stale_revision':
      return 'stale'
    case 'record_archived':
    case 'not_found':
      return 'gone'
    case 'forbidden':
    case 'field_write_forbidden':
    case 'record_lifecycle_topology_authority_required':
      return 'forbidden'
    default:
      return 'invalid'
  }
}
function recordRefusal(error: unknown): RecordRefusal {
  if (!(error instanceof HttpError))
    // The contract does not allow it, so it was not even sent.
    return error instanceof Error && error.message === 'TRANSPORT_BODY'
      ? 'invalid'
      : 'failed'
  if (error.recovery === 'diff') return 'stale'
  if (incomplete.has(error.code)) return 'incomplete'
  if (error.code === 'record_archived') return 'gone'
  switch (error.status) {
    case 400:
      return 'invalid'
    case 403:
      return 'forbidden'
    case 404:
      return 'gone'
    default:
      return 'failed'
  }
}

function createRecordsApi(
  api: ReturnType<typeof createApi>,
  guard: Guard,
): RecordsApi {
  async function settled<Value>(answer: Promise<Value>) {
    try {
      return await guard(answer)
    } catch (error) {
      return recordRefusal(error)
    }
  }
  // The answer in the words of the server.
  function recordQuery({ typeId, search, filter, sorts }: RecordQuestion) {
    return {
      typeIds: [typeId],
      ...(search !== '' && { search }),
      ...(filter && { filter }),
      ...(sorts.length > 0 && { fieldSorts: sorts }),
    }
  }
  return {
    members: (projectId, signal) => guard(api.listMembers(projectId, signal)),
    query: async (question, window, signal) => {
      const { items, total, configRevision } = await guard(
        api.queryRecords(
          question.projectId,
          { ...recordQuery(question), ...window, includeTotal: true },
          signal,
        ),
      )
      if (total === undefined) throw new Error('RECORDS_TOTAL')
      return { items, total, configRevision }
    },
    locate: async (question, recordId, signal) => {
      const { position } = await guard(
        api.queryRecords(
          question.projectId,
          {
            ...recordQuery(question),
            limit: 1,
            includeTotal: false,
            positionOf: recordId,
          },
          signal,
        ),
      )
      return position ?? null
    },
    readCreateForm: (projectId, typeId, signal) =>
      guard(api.readCreateForm({ projectId, typeId }, signal)),
    create: (projectId, key, { typeId, configRevision, title, change }) =>
      settled(
        api.createRecord(projectId, key, {
          typeId,
          expectedConfigRevision: configRevision,
          title,
          ...change,
        }),
      ),
    read: (place, signal) =>
      orNull(
        guard(
          Promise.all([
            api.readRecord(place, signal),
            api.readRecordForm(place, signal),
            api.listMembers(place.projectId, signal),
          ]).then(([record, { fields }, members]) => ({
            record,
            fields,
            members,
          })),
        ),
      ),
    change: (place, revision, change) =>
      settled(api.changeRecord(place, { ...change, revision })),
    changeAll: async (projectId, configRevision, edits) => {
      const batch = { expectedConfigRevision: configRevision }
      const moved = edits.flatMap(({ recordId: id, revision, change }) =>
        change.status === undefined
          ? []
          : [{ id, revision, status: change.status }],
      )
      // The server moves items on their own, apart from all other changes.
      if (
        moved.length > 0 &&
        edits.some(
          ({ change: { status, ...rest } }) =>
            status === undefined || Object.keys(rest).length > 0,
        )
      )
        return 'invalid'
      const answer = await settled(
        moved.length > 0
          ? api.moveRecords(projectId, newKey(), { ...batch, items: moved })
          : api.changeRecords(projectId, newKey(), {
              ...batch,
              items: edits.map(({ recordId: id, revision, change }) => {
                const { status: _, ...rest } = change
                return { id, revision, ...rest }
              }),
            }),
      )
      if (typeof answer === 'string') return answer
      if (answer.changed) return answer.changed
      const [first = 'invalid', ...others] = answer.refused.map(itemRefusal)
      // What the list shows is old, which matters more than any other reason.
      return others.find((one) => one === 'stale' || one === 'gone') ?? first
    },
    listHistory: (place, cursor, signal) =>
      guard(api.listHistory(place, cursor, signal)),
    listComments: (place, cursor, signal) =>
      guard(api.listComments(place, cursor, signal)),
    newKey,
    addComment: (place, key, { text, mentions }) =>
      settled(
        api.addComment(place, key, {
          body: text,
          mentionMemberIds: [...mentions],
        }),
      ),
    correctComment: (place, { id, revision }, { text, mentions }) =>
      settled(
        api.correctComment(
          { ...place, commentId: id },
          { body: text, mentionMemberIds: [...mentions], revision },
        ),
      ),
  }
}
function createWorkloadApi(
  api: ReturnType<typeof createApi>,
  guard: Guard,
): WorkloadApi {
  return {
    listMembers: (spaceId, signal) =>
      guard(api.listSpaceMembers(spaceId, signal)),
    query: (
      spaceId,
      { memberIds, dateRange, search, onlyScheduled, order },
      cursor,
      signal,
    ) =>
      guard(
        api.queryWorkload(
          spaceId,
          {
            scope: 'team',
            memberIds: [...memberIds],
            dateRange,
            ...(search !== '' && { search }),
            includeUnscheduled: true,
            onlyScheduledMembers: onlyScheduled,
            memberSort: order,
            limit: 200,
            ...(cursor !== undefined && { cursor }),
          },
          signal,
        ),
      ),
  }
}

// What the pages of a project share, with the types of its items.
export type ItemPlaces = Places<RecordType>
export type { NewItemProps, RecordType }
export type Api = {
  readonly spaces: SpacesApi<RecordType>
  readonly records: RecordsApi
  readonly workload: WorkloadApi
}

export async function bootstrap() {
  const config = await loadConfig()
  const api = createApi()
  // The server has no renewal. Reading the session again keeps what is on the
  // screen while the same person is signed in.
  const session = new Session({
    verify: api.readSession,
    renew: api.readSession,
  })
  const guard = createGuard(session)
  return {
    config,
    session,
    access: createAccess(api, session),
    api: {
      spaces: createSpacesApi(api, guard),
      records: createRecordsApi(api, guard),
      workload: createWorkloadApi(api, guard),
    },
  }
}
