import {
  Session,
  type Credentials,
  type Invitation,
  type InvitationFailure,
  type PasswordChange,
  type PasswordRefusal,
  type SignInFailure,
} from '@aster/identity'
import type { CancellationSignal } from '@aster/platform'
import { HttpError, loadConfig } from '@aster/transport'
import type { InboxApi } from '@aster/inbox'
import type { FoundItem, SearchApi } from '@aster/search'
import type {
  MemberRefusal,
  MembersApi,
  PlaceRefusal,
  RecycleBinApi,
  RecycleRefusal,
  SettingsApi,
  SettingsRefusal,
  SpacesApi,
} from '@aster/spaces'
import type { RecordRefusal, RecordsApi, WorkloadApi } from '@aster/work-items'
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
function passwordRefusal(error: unknown): PasswordRefusal {
  if (!(error instanceof HttpError)) return 'failed'
  if (error.status === 403) {
    if (error.code === 'invalid_current_password') return 'rejected'
    if (error.code === 'account_password_required') return 'none'
    if (error.code === 'recent_authentication_required') return 'signInAgain'
    return 'failed'
  }
  if (error.status === 409 && error.code === 'password_login_not_configured')
    return 'none'
  return error.status === 429 ? 'limited' : 'failed'
}

// What a person can do in front of the product, and the way out of it.
function createAccess(
  api: ReturnType<typeof createApi>,
  session: Session,
  guard: Guard,
) {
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
    changePassword: async (
      change: PasswordChange,
    ): Promise<PasswordRefusal | undefined> => {
      try {
        await guard(api.changePassword(change))
      } catch (error) {
        return passwordRefusal(error)
      }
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
      if (!(error instanceof HttpError)) throw error
      // Another tab signed in again. The next try has the new token.
      const outdated = error.code === 'csrf_token_required'
      if (
        (error.status === 401 || outdated) &&
        // A late answer says nothing about the session of the next person.
        session.read().epoch === epoch &&
        session.read().state === 'authenticated'
      )
        await session.renew()
      // It says nothing about the rights of this person.
      throw outdated ? new Error('SESSION_OUTDATED') : error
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

function placeRefusal(error: unknown): PlaceRefusal {
  if (!(error instanceof HttpError))
    // The contract does not allow it, so it was not even sent.
    return error instanceof Error && error.message === 'TRANSPORT_BODY'
      ? 'invalid'
      : 'failed'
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

function createSpacesApi(
  api: ReturnType<typeof createApi>,
  guard: Guard,
): SpacesApi {
  async function settled<Value>(answer: Promise<Value>) {
    try {
      return await guard(answer)
    } catch (error) {
      return placeRefusal(error)
    }
  }
  return {
    listSpaces: (signal) => guard(api.listSpaces(signal)),
    listProjects: (signal) => guard(api.listProjects(signal)),
    readWorkspace: (projectId, signal) =>
      orNull(guard(api.readWorkspace(projectId, signal))),
    createSpace: (name) => settled(api.createSpace({ name })),
    listTemplates: (signal) => guard(api.listProjectTemplates(signal)),
    createProject: (key, project) => settled(api.createProject(key, project)),
    newKey,
  }
}

function memberRefusal(error: unknown): MemberRefusal {
  if (!(error instanceof HttpError)) return 'failed'
  switch (error.code) {
    case 'last_project_admin':
    case 'last_space_admin':
      return 'lastAdmin'
    case 'member_has_assignments':
      return 'assigned'
  }
  if (error.status === 403) return 'forbidden'
  return error.status === 404 ? 'gone' : 'failed'
}
function createMembersApi(
  api: ReturnType<typeof createApi>,
  guard: Guard,
): MembersApi {
  async function settled<Value>(answer: Promise<Value>) {
    try {
      return await guard(answer)
    } catch (error) {
      return memberRefusal(error)
    }
  }
  return {
    space: {
      list: (spaceId, signal) => guard(api.listSpaceMembers(spaceId, signal)),
      candidates: (spaceId, signal) =>
        guard(api.listSpaceCandidates(spaceId, signal)),
      set: (spaceId, memberId, role) =>
        settled(api.setSpaceMember({ spaceId, memberId }, { role })),
      remove: async (spaceId, memberId) =>
        (await settled(api.removeSpaceMember({ spaceId, memberId }))) ??
        undefined,
    },
    project: {
      list: (projectId, signal) => guard(api.listMembers(projectId, signal)),
      candidates: (projectId, signal) =>
        guard(api.listProjectCandidates(projectId, signal)),
      set: (projectId, memberId, role) =>
        settled(api.setProjectMember({ projectId, memberId }, { role })),
      remove: async (projectId, memberId) =>
        (await settled(api.removeProjectMember({ projectId, memberId }))) ??
        undefined,
    },
  }
}

function settingsRefusal(error: unknown): SettingsRefusal {
  if (!(error instanceof HttpError))
    // The contract does not allow it, so it was not even sent.
    return error instanceof Error && error.message === 'TRANSPORT_BODY'
      ? 'invalid'
      : 'failed'
  if (error.recovery === 'diff') return 'stale'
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

function createSettingsApi(
  api: ReturnType<typeof createApi>,
  guard: Guard,
): SettingsApi {
  return {
    read: (spaceId, signal) => guard(api.readSpaceSettings(spaceId, signal)),
    save: async (spaceId, body) => {
      try {
        return await guard(api.changeSpaceSettings(spaceId, body))
      } catch (error) {
        return settingsRefusal(error)
      }
    },
  }
}

const linkedCodes = new Set([
  'space_has_cross_project_plan_dependencies',
  'space_has_cross_project_date_rules',
  'space_has_cross_project_date_rule_bindings',
  'space_has_cross_space_relations',
  'project_has_cross_project_plan_dependencies',
  'project_has_cross_project_date_rules',
  'project_has_cross_project_date_rule_bindings',
  'project_has_cross_space_relations',
])
function recycleRefusal(error: unknown): RecycleRefusal {
  if (!(error instanceof HttpError)) return 'failed'
  if (error.status === 403) return 'forbidden'
  if (error.status === 404) return 'gone'
  if (error.status === 409) {
    if (
      error.code === 'stale_space_lifecycle_revision' ||
      error.code === 'stale_project_lifecycle_revision'
    )
      return 'stale'
    if (error.code === 'space_confirmation_mismatch') return 'nameMismatch'
    if (linkedCodes.has(error.code)) return 'linked'
  }
  return 'failed'
}

function createRecycleBinApi(
  api: ReturnType<typeof createApi>,
  guard: Guard,
): RecycleBinApi {
  async function settled<Value>(step: () => Promise<Value>) {
    try {
      return await step()
    } catch (error) {
      return recycleRefusal(error)
    }
  }
  return {
    // Always fetch the latest lifecycle revision before recycling.
    recycleSpace: (spaceId, confirmName) =>
      settled(async () => {
        const { revision } = await guard(api.readSpaceLifecycle(spaceId))
        return guard(api.recycleSpace(spaceId, { revision, confirmName }))
      }),
    listSpaces: (cursor, signal) =>
      guard(
        api.listSpaceRecycleBin(
          { limit: 20, ...(cursor !== undefined && { cursor }) },
          signal,
        ),
      ),
    restoreSpace: (spaceId, revision) =>
      settled(() =>
        guard(api.restoreSpaceFromRecycleBin(spaceId, { revision })),
      ),
    recycleProject: (projectId) =>
      settled(async () => {
        const { revision } = await guard(api.readProjectLifecycle(projectId))
        return guard(api.deleteProject(projectId, revision))
      }),
    listProjects: (cursor, signal) =>
      guard(
        api.listProjectRecycleBin(
          { limit: 20, ...(cursor !== undefined && { cursor }) },
          signal,
        ),
      ),
    restoreProject: (projectId, revision) =>
      settled(() =>
        guard(api.restoreProjectFromRecycleBin(projectId, { revision })),
      ),
  }
}

const incomplete = new Set([
  'required_field',
  'transition_required_field',
  'create_form_required_field',
  'create_form_required_role',
  'business_line_required',
])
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
  return {
    members: (projectId, signal) => guard(api.listMembers(projectId, signal)),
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

function createInboxApi(
  api: ReturnType<typeof createApi>,
  guard: Guard,
): InboxApi {
  return {
    list: (question, signal) => guard(api.listNotifications(question, signal)),
    countUnread: (signal) => guard(api.countUnread(signal)),
    read: async ({ id, mergeCount }) => {
      try {
        const { readAt } = await guard(api.markRead(id, { mergeCount }))
        return readAt === undefined ? 'newer' : 'read'
      } catch (error) {
        // A message that is gone needs nobody to read it.
        return error instanceof HttpError && error.status === 404
          ? 'read'
          : 'failed'
      }
    },
    listUnread: async (cursor) => {
      try {
        return await guard(
          api.listNotifications({
            unreadOnly: true,
            ...(cursor !== undefined && { cursor }),
          }),
        )
      } catch {
        return undefined
      }
    },
    readMany: async (seen) => {
      try {
        await guard(api.markAllRead({ items: [...seen] }))
        return true
      } catch {
        return false
      }
    },
  }
}

type Hit = Awaited<
  ReturnType<ReturnType<typeof createApi>['listRecent']>
>[number]
function toFound({ id, spaceId, title, matchedScopes, snippet }: Hit) {
  const [scope] = matchedScopes
  return {
    id,
    spaceId,
    title,
    ...(scope !== undefined && {
      match: {
        place: scope === 'title' ? ('title' as const) : ('body' as const),
        text: snippet.text,
        ranges: snippet.highlights,
      },
    }),
  }
}
function toItems(hits: readonly Hit[]): FoundItem[] {
  return hits.flatMap((hit) =>
    hit.kind === 'work_item' && hit.projectId !== undefined
      ? {
          ...toFound(hit),
          projectId: hit.projectId,
          done: hit.statusCategory === 'done',
        }
      : [],
  )
}
function createSearchApi(
  api: ReturnType<typeof createApi>,
  guard: Guard,
): SearchApi {
  return {
    find: async (query, signal) => {
      const groups = await guard(
        api.search(
          {
            query,
            // Only what has a page to go to.
            categories: ['work_items', 'projects'],
            includeCompleted: true,
            limit: 10,
          },
          signal,
        ),
      )
      const of = (category: 'work_items' | 'projects') =>
        groups.find((group) => group.category === category)?.items ?? []
      return {
        items: toItems(of('work_items')),
        projects: of('projects').map(toFound),
        partial: groups.some(({ nextCursor }) => nextCursor !== undefined),
      }
    },
    recent: async (signal) => toItems(await guard(api.listRecent(signal))),
    visit: ({ projectId, recordId }) =>
      guard(api.recordVisit({ kind: 'work_item', projectId, id: recordId })),
  }
}

export type Api = {
  readonly inbox: InboxApi
  readonly search: SearchApi
  readonly spaces: SpacesApi
  readonly records: RecordsApi
  readonly workload: WorkloadApi
  readonly members: MembersApi
  readonly settings: SettingsApi
  readonly recycleBin: RecycleBinApi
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
    access: createAccess(api, session, guard),
    api: {
      inbox: createInboxApi(api, guard),
      search: createSearchApi(api, guard),
      spaces: createSpacesApi(api, guard),
      records: createRecordsApi(api, guard),
      workload: createWorkloadApi(api, guard),
      members: createMembersApi(api, guard),
      settings: createSettingsApi(api, guard),
      recycleBin: createRecycleBinApi(api, guard),
    },
  }
}
