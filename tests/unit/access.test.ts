import { afterEach, expect, it, vi } from 'vitest'
import { bootstrap } from '../../apps/web/src/composition'
import { openDirectory } from '../../apps/web/src/server/directory'
import { openLinks } from '../../apps/web/src/server/links'
import { openNodes } from '../../apps/web/src/server/nodes'
import { openProjectSettings } from '../../apps/web/src/server/project-settings'
import { openWorkTime } from '../../apps/web/src/server/work-time'
import { openRecordList } from '../../apps/web/src/server/record-list'
import { openRecycleBin } from '../../apps/web/src/server/recycle-bin'
import { openSearch } from '../../apps/web/src/server/search'
import {
  invitation,
  member as session,
  modules,
  projects,
  relations,
  spaces,
  types,
} from '../browser/session'
import { recordId } from '../browser/records'
import { recentAnswer, searchAnswer } from '../browser/search'

const { signal } = new AbortController()
const refuse = (status: number, code = 'refused') =>
  Response.json({ code, message: '' }, { status })
const done = () => new Response(null, { status: 204 })

afterEach(() => {
  vi.unstubAllGlobals()
})
let tokens: (string | null)[] = []
async function start(
  answers: Record<string, () => Response | Promise<Response>>,
) {
  tokens = []
  vi.stubGlobal('fetch', (path: string, init: RequestInit) => {
    if (path === '/runtime-config.json')
      return Promise.resolve(
        Response.json({ deployment: 'private', locale: 'en' }),
      )
    if (init.method !== 'GET')
      tokens.push(new Headers(init.headers).get('x-csrf-token'))
    const key =
      (init.method ?? '') + ' ' + path.replace(/^\/open\/v1\/(?:auth\/)?/, '')
    const answer = answers[key]
    return answer
      ? Promise.resolve(answer())
      : Promise.reject(new TypeError('offline'))
  })
  return bootstrap()
}

it('names the reason of a refused sign-in', async () => {
  for (const [answer, reason] of [
    [() => refuse(401), 'rejected'],
    [() => refuse(401, 'invalid_login_credentials'), 'rejected'],
    [() => refuse(401, 'unauthenticated'), 'noOrganization'],
    [() => refuse(403), 'failed'],
    [() => refuse(429), 'limited'],
    [() => refuse(500), 'failed'],
    [() => refuse(500, 'unauthenticated'), 'failed'],
  ] as const) {
    const { access, session } = await start({ 'POST session': answer })
    expect(await access.signIn({ login: 'a', password: 'b' })).toBe(reason)
    expect(session.read().state).toBe('unknown')
  }
})

it('is signed in only after the browser sent the session back', async () => {
  const answers = {
    'POST session': done,
    'GET session': () => refuse(401),
  }
  const app = await start(answers)
  const credentials = { login: 'a', password: 'b' }
  expect(await app.access.signIn(credentials)).toBe('failed')
  expect(app.session.read().state).toBe('anonymous')
  answers['GET session'] = () => Response.json(session)
  expect(await app.access.signIn(credentials)).toBeUndefined()
  expect(app.session.read()).toMatchObject({
    state: 'authenticated',
    principal: { tenantId: 'north', memberId: 'maya' },
  })
})

it('keeps the session until the server ended it', async () => {
  const answers: Record<string, () => Response> = {
    'GET session': () => Response.json(session),
  }
  const app = await start(answers)
  await app.session.verify()
  expect(await app.access.signOut()).toBe(false)
  expect(app.session.read().state).toBe('authenticated')
  answers['DELETE session'] = () => refuse(401)
  expect(await app.access.signOut()).toBe(true)
  expect(app.session.read().state).toBe('anonymous')
})

it('asks the server once when a person signs out twice', async () => {
  const app = await start({
    'GET session': () => Response.json(session),
    'DELETE session': done,
  })
  await app.session.verify()
  const both = [app.access.signOut(), app.access.signOut()]
  expect(await Promise.all(both)).toEqual([true, true])
  expect(tokens).toEqual([session.csrfToken])
})

it('can sign out after another tab signed in again', async () => {
  const answers: Record<string, () => Response> = {
    'GET session': () => Response.json(session),
    'DELETE session': () => refuse(403),
  }
  const app = await start(answers)
  await app.session.verify()
  const { epoch } = app.session.read()
  answers['GET session'] = () =>
    Response.json({ ...session, csrfToken: 'newer' })
  expect(await app.access.signOut()).toBe(false)
  expect(app.session.read()).toMatchObject({ state: 'authenticated', epoch })
  answers['DELETE session'] = done
  expect(await app.access.signOut()).toBe(true)
  expect(tokens).toEqual([session.csrfToken, 'newer'])
})

it('names the state of an invitation', async () => {
  for (const [answer, state] of [
    [() => refuse(404), 'gone'],
    [() => refuse(429), 'limited'],
    [() => refuse(500), 'failed'],
    [
      () => Response.json(invitation),
      {
        organization: 'Orbit Labs',
        name: 'Maya Patel',
        login: 'maya.patel',
      },
    ],
  ] as const) {
    const { access } = await start({ 'POST password-setup:inspect': answer })
    expect(await access.openInvitation('token', signal)).toEqual(state)
  }
  const { access } = await start({
    'POST password-setup:complete': () => refuse(404),
  })
  expect(await access.setPassword('token', 'correct horse')).toBe('gone')
})

it('checks the session again when an answer needs a sign-in', async () => {
  const answers = {
    'GET session': () => Response.json(session),
    'GET spaces': () => Response.json({ items: spaces }),
  }
  const { api, session: current } = await start(answers)
  await current.verify()
  expect(await api.spaces.listSpaces(signal)).toEqual(spaces)
  const { epoch } = current.read()
  answers['GET spaces'] = () => refuse(403)
  await expect(api.spaces.listSpaces(signal)).rejects.toThrow()
  expect(current.read()).toMatchObject({ state: 'authenticated', epoch })
  answers['GET spaces'] = () => refuse(401)
  // The same person has another session, then somebody else has one.
  await expect(api.spaces.listSpaces(signal)).rejects.toThrow()
  expect(current.read()).toMatchObject({ state: 'authenticated', epoch })
  answers['GET session'] = () => Response.json({ ...session, memberId: 'liam' })
  const late = [api.spaces.listSpaces(signal), api.spaces.listSpaces(signal)]
  for (const answer of late) await expect(answer).rejects.toThrow()
  expect(current.read()).toMatchObject({
    state: 'authenticated',
    principal: { memberId: 'liam' },
  })
  expect(current.read().epoch).toBeGreaterThan(epoch)
  answers['GET session'] = () => refuse(503)
  await expect(api.spaces.listSpaces(signal)).rejects.toThrow()
  expect(current.read().state).toBe('locked')
  answers['GET session'] = () => Response.json(session)
  await current.verify()
  answers['GET session'] = () => refuse(401)
  await expect(api.spaces.listSpaces(signal)).rejects.toThrow()
  expect(current.read().state).toBe('anonymous')
})

it('tells a project that is not there from a failure', async () => {
  const [project] = projects
  const answers = {
    'GET projects/apollo/workspace': () =>
      Response.json({ project, role: 'viewer', types, modules, relations }),
  }
  const { api } = await start(answers)
  expect(await api.spaces.readWorkspace('apollo', signal)).toEqual({
    project,
    role: 'viewer',
    types,
    modules,
    relations,
  })
  answers['GET projects/apollo/workspace'] = () => refuse(404)
  expect(await api.spaces.readWorkspace('apollo', signal)).toBeNull()
  answers['GET projects/apollo/workspace'] = () => refuse(500)
  await expect(api.spaces.readWorkspace('apollo', signal)).rejects.toThrow()
})

it('finds the place of an item in a list', async () => {
  const question = {
    projectId: 'apollo',
    typeId: 'story',
    search: '',
    filter: undefined,
    sorts: [],
  }
  const query = 'POST projects/apollo/records:query'
  const answers = {
    'GET session': () => Response.json(session),
    [query]: () =>
      Response.json({ configRevision: 7, items: [], total: 240, position: 31 }),
  }
  const { api, session: current } = await start(answers)
  await current.verify()
  const list = openRecordList(api.server)
  const id = '01981f3e-7b52-7d3a-9c41-3f2b6a1d5e90'
  expect(await list.locate(question, id, signal)).toBe(31)
  const first = { offset: 0, limit: 100 }
  expect(await list.query(question, first, signal)).toEqual({
    items: [],
    total: 240,
    configRevision: 7,
  })
  // The item does not belong to the answer, and the count is missing.
  answers[query] = () => Response.json({ configRevision: 7, items: [] })
  expect(await list.locate(question, id, signal)).toBeNull()
  await expect(list.query(question, first, signal)).rejects.toThrow(
    'RECORDS_TOTAL',
  )
})

it('changes several items together or none of them', async () => {
  const id = '01981f3e-7b52-7d3a-9c41-3f2b6a1d5e90'
  const revision = '1'.repeat(64)
  const next = '2'.repeat(64)
  const batch = 'POST projects/apollo/records/batch-'
  const sent: string[] = []
  const answer = (name: string, value: unknown) => () => {
    sent.push(name)
    return Response.json(value)
  }
  const allowed = {
    configRevision: 1,
    canApply: true,
    previewHash: 'a'.repeat(64),
    items: [{ id, allowed: true }],
  }
  const done = { configRevision: 1, items: [{ id, revision: next }] }
  const answers = {
    'GET session': () => Response.json(session),
    [batch + 'update:preview']: answer('check', allowed),
    [batch + 'update:apply']: answer('change', done),
    [batch + 'transition:preview']: answer('check move', allowed),
    [batch + 'transition:apply']: answer('move', done),
  }
  const { api, session: current } = await start(answers)
  await current.verify()
  const list = openRecordList(api.server)
  const edit = { recordId: id, revision, change: { title: 'New' } }
  const move = { recordId: id, revision, change: { status: 'doing' } }
  const change = (
    edits: {
      recordId: string
      revision: string
      change: { title?: string; status?: string }
    }[],
  ) => list.changeAll('apollo', 1, edits)
  expect(await change([edit])).toEqual(done.items)
  expect(await change([move])).toEqual(done.items)
  expect(sent.splice(0)).toEqual(['check', 'change', 'check move', 'move'])
  // One request holds only one of the two.
  const both = { ...edit, change: { title: 'New', status: 'doing' } }
  expect(await change([edit, move])).toBe('invalid')
  expect(await change([both])).toBe('invalid')
  expect(sent).toEqual([])
  for (const [code, refusal] of [
    ['stale_revision', 'stale'],
    ['record_archived', 'gone'],
    ['forbidden', 'forbidden'],
    ['record_lifecycle_topology_authority_required', 'forbidden'],
    ['transition_required_field', 'incomplete'],
    ['detail_form_required_field', 'incomplete'],
    ['invalid_value', 'invalid'],
  ] as const) {
    answers[batch + 'update:preview'] = answer('check', {
      configRevision: 1,
      canApply: false,
      items: [{ id, allowed: false, code }],
    })
    expect(await change([edit]), code).toBe(refusal)
  }
  // The reason can lie in a field alone, and an old list matters more than any other one.
  const second = '01981f3e-7b52-7d3a-9c41-3f2b6a1d5e91'
  const refuse = (...items: object[]) => {
    answers[batch + 'update:preview'] = answer('check', {
      configRevision: 1,
      canApply: false,
      items: items.map((item, index) => ({
        id: index === 0 ? id : second,
        allowed: false,
        ...item,
      })),
    })
  }
  refuse({
    fieldErrors: [
      { property: 'title', message: 'Denied', code: 'field_write_forbidden' },
    ],
  })
  expect(await change([edit])).toBe('forbidden')
  refuse({ code: 'invalid_value' }, { code: 'stale_revision' })
  expect(await change([edit, { ...edit, recordId: second }])).toBe('stale')
  // A refused check sends no change.
  expect(new Set(sent)).toEqual(new Set(['check']))
})

it('maps password change refusals and renews on 401', async () => {
  const change = {
    currentPassword: 'correct horse',
    newPassword: 'battery staple',
  }
  for (const [answer, expected] of [
    [done, undefined],
    [() => refuse(403, 'invalid_current_password'), 'rejected'],
    [() => refuse(429, 'login_temporarily_locked'), 'limited'],
    [() => refuse(429, 'other'), 'limited'],
    [() => refuse(409, 'other'), 'failed'],
    [() => refuse(403, 'account_password_required'), 'none'],
    [() => refuse(403, 'other'), 'failed'],
    [() => refuse(500), 'failed'],
  ] as const) {
    const app = await start({
      'GET session': () => Response.json(session),
      'PUT me/password': answer,
    })
    await app.session.verify()
    expect(await app.access.changePassword(change)).toBe(expected)
    expect(tokens).toEqual([session.csrfToken])
  }
  const answers: Record<string, () => Response> = {
    'GET session': () => Response.json(session),
    'PUT me/password': () => refuse(401, 'unauthenticated'),
  }
  const app = await start(answers)
  await app.session.verify()
  answers['GET session'] = () => refuse(401, 'unauthenticated')
  expect(await app.access.changePassword(change)).toBe('failed')
  expect(app.session.read().state).toBe('anonymous')
})

it('reads the new session after changing a password, even during another check', async () => {
  const answers: Record<string, () => Response | Promise<Response>> = {
    'GET session': () => Response.json(session),
    'PUT me/password': done,
    'DELETE session': done,
  }
  const app = await start(answers)
  await app.session.verify()
  const { epoch } = app.session.read()
  let finish!: (response: Response) => void
  answers['GET session'] = () =>
    new Promise<Response>((resolve) => {
      finish = resolve
    })
  const previous = app.session.renew()
  answers['GET session'] = () =>
    Response.json({ ...session, csrfToken: 'rotated', login: 'maya.p' })
  expect(
    await app.access.changePassword({
      currentPassword: 'correct horse',
      newPassword: 'battery staple',
    }),
  ).toBeUndefined()
  finish(Response.json(session))
  await previous
  expect(app.session.read()).toMatchObject({
    state: 'authenticated',
    epoch,
    principal: { login: 'maya.p' },
  })
  expect(await app.access.signOut()).toBe(true)
  expect(tokens).toEqual([session.csrfToken, 'rotated'])
})

it('cannot reopen the session if sign-out wins the password change race', async () => {
  let finish!: (response: Response) => void
  const app = await start({
    'GET session': () => Response.json(session),
    'PUT me/password': () =>
      new Promise<Response>((resolve) => {
        finish = resolve
      }),
    'DELETE session': done,
  })
  await app.session.verify()
  const change = app.access.changePassword({
    currentPassword: 'correct horse',
    newPassword: 'battery staple',
  })
  expect(await app.access.signOut()).toBe(true)
  finish(done())
  expect(await change).toBe('failed')
  expect(app.session.read().state).toBe('anonymous')
})

it('can go on writing after another tab signed in again', async () => {
  const answers: Record<string, () => Response> = {
    'GET session': () => Response.json(session),
    'POST spaces': () => refuse(403, 'csrf_token_required'),
  }
  const app = await start(answers)
  await app.session.verify()
  answers['GET session'] = () =>
    Response.json({ ...session, csrfToken: 'newer' })
  // Not a matter of rights.
  expect(await app.api.spaces.createSpace('key', 'Design')).toBe('failed')
  answers['POST spaces'] = () => refuse(403)
  expect(await app.api.spaces.createSpace('key', 'Design')).toBe('forbidden')
  expect(tokens).toEqual([session.csrfToken, 'newer'])
})

it('maps organization directory refusals by status and code', async () => {
  for (const [status, code, expected] of [
    [403, 'tenant_owner_required', 'ownerOnly'],
    [403, 'recent_authentication_required', 'signInAgain'],
    [403, 'tenant_admin_required', 'forbidden'],
    [404, 'tenant_member_not_found', 'gone'],
    [409, 'login_taken', 'loginTaken'],
    [409, 'last_tenant_owner', 'lastOwner'],
    [409, 'owner_requires_human_member', 'humanOwner'],
    [409, 'last_space_admin', 'lastSpaceAdmin'],
    [409, 'last_project_admin', 'lastProjectAdmin'],
    [409, 'member_login_required', 'loginRequired'],
    [409, 'tenant_member_inactive', 'inactive'],
    [409, 'other_conflict', 'failed'],
    [400, 'invalid_login', 'loginInvalid'],
    [400, 'invalid_tenant_member_name', 'nameInvalid'],
    [400, 'other_bad_request', 'failed'],
    [500, 'internal', 'failed'],
  ] as const) {
    const app = await start({
      'GET session': () => Response.json(session),
      'PUT tenant/members/liam/role': () => refuse(status, code),
    })
    await app.session.verify()
    expect(
      await openDirectory(app.api.server).setRole('liam', 'admin'),
      `${String(status)} ${code}`,
    ).toBe(expected)
    expect(tokens).toEqual([session.csrfToken])
  }
  const app = await start({
    'GET session': () => Response.json(session),
    'GET tenant/members': () => refuse(403, 'tenant_admin_required'),
  })
  await app.session.verify()
  expect(await openDirectory(app.api.server).list(signal)).toBeNull()

  // Somebody took the administration away while the page was open.
  let tenantAdmin = true
  const changed = await start({
    'GET session': () => Response.json({ ...session, tenantAdmin }),
    'GET tenant/members': () => refuse(403, 'tenant_admin_required'),
  })
  await changed.session.verify()
  tenantAdmin = false
  expect(await openDirectory(changed.api.server).list(signal)).toBeNull()
  expect(changed.session.read()).toMatchObject({
    state: 'authenticated',
    principal: { tenantAdmin: false },
  })
})

it('maps recycle bin refusals and reads latest lifecycle revision before recycling', async () => {
  const spaceLifecycle = { id: 'design', name: 'Design', revision: 7 }
  const projectLifecycle = {
    id: 'apollo',
    spaceId: 'design',
    name: 'Apollo',
    revision: 9,
  }
  const linked = [
    'space_has_cross_project_plan_dependencies',
    'space_has_cross_project_date_rules',
    'space_has_cross_project_date_rule_bindings',
    'space_has_cross_space_relations',
    'project_has_cross_project_plan_dependencies',
    'project_has_cross_project_date_rules',
    'project_has_cross_project_date_rule_bindings',
    'project_has_cross_space_relations',
  ] as const

  for (const [answer, expected] of [
    [() => refuse(403), 'forbidden'],
    [() => refuse(404), 'gone'],
    [() => refuse(409, 'stale_space_lifecycle_revision'), 'stale'],
    [() => refuse(409, 'stale_project_lifecycle_revision'), 'stale'],
    [() => refuse(409, 'space_confirmation_mismatch'), 'nameMismatch'],
    ...linked.map((code) => [() => refuse(409, code), 'linked'] as const),
    [() => refuse(409, 'space_has_unknown_link'), 'failed'],
    [() => refuse(409, 'project_has_unknown_link'), 'failed'],
    [() => refuse(400, 'invalid'), 'failed'],
    [() => refuse(500), 'failed'],
  ] as const) {
    const app = await start({
      'GET session': () => Response.json(session),
      'GET spaces/design/lifecycle': () => Response.json(spaceLifecycle),
      'POST spaces/design:recycle': answer,
    })
    await app.session.verify()
    expect(
      await openRecycleBin(app.api.server).recycleSpace('design', 'Design'),
    ).toBe(expected)
  }

  // Lifecycle revision is fetched before recycling both spaces and projects.
  const recycledSpace = { ...spaceLifecycle, revision: 8 }
  const recycledProject = { ...projectLifecycle, revision: 10 }
  const app = await start({
    'GET session': () => Response.json(session),
    'GET spaces/design/lifecycle': () => Response.json(spaceLifecycle),
    'POST spaces/design:recycle': () => Response.json(recycledSpace),
    'GET projects/apollo/lifecycle': () => Response.json(projectLifecycle),
    'DELETE projects/apollo?revision=9': () => Response.json(recycledProject),
  })
  await app.session.verify()
  expect(
    await openRecycleBin(app.api.server).recycleSpace('design', 'Design'),
  ).toEqual(recycledSpace)
  expect(await openRecycleBin(app.api.server).recycleProject('apollo')).toEqual(
    recycledProject,
  )
})

it('does not finish a move for the person who signed in meanwhile', async () => {
  const app = await start({
    'GET session': () => Response.json(session),
    'GET spaces/design/lifecycle': async () => {
      await Promise.resolve()
      app.session.logout()
      await app.session.verify()
      return Response.json({ id: 'design', name: 'Design', revision: 7 })
    },
  })
  await app.session.verify()
  expect(
    await openRecycleBin(app.api.server).recycleSpace('design', 'Design'),
  ).toBe('failed')
  expect(tokens).toEqual([])
})

it('names the type that cannot use a workflow when publishing', async () => {
  const code = 'invalid_project_node_role'
  const location = {
    section: 'workflows',
    id: 'delivery',
    name: 'Delivery',
    itemName: 'QA',
    workItemTypeName: 'Bug',
  }
  const app = await start({
    'GET session': () => Response.json(session),
    'POST projects/apollo/definition-draft:preview': () =>
      Response.json({
        changes: [],
        affectedTypes: [],
        issues: [{ code, location }, { code: 'blocked' }],
      }),
  })
  await app.session.verify()
  const definition = {
    types: [],
    fields: [],
    forms: [],
    workflows: [],
    roles: [],
    relations: [],
  }
  const settings = {
    projectRevision: 2,
    draft: { revision: 1, projectRevision: 2, definition },
    published: { revision: 1, definition },
  }
  expect(
    await openProjectSettings(app.api.server).preview(
      'apollo',
      settings,
      false,
    ),
  ).toEqual({
    changes: [],
    affectedTypes: [],
    issues: [{ code, place: 'Delivery · QA · Bug' }, { code: 'blocked' }],
  })
})

it('names the reason why a link was refused', async () => {
  const link = { relationId: 'blocks', sourceId: recordId, targetId: recordId }
  for (const [status, code, expected] of [
    [403, 'record_link_capacity_forbidden', 'adminOnly'],
    [403, 'record_hierarchy_write_forbidden', 'adminOnly'],
    [403, 'forbidden', 'forbidden'],
    [404, 'not_found', 'gone'],
    [409, 'relation_limit', 'limit'],
    [409, 'record_hierarchy_parent_exists', 'hasParent'],
    [409, 'record_hierarchy_cycle', 'cycle'],
    [409, 'record_hierarchy_too_deep', 'tooDeep'],
    [409, 'record_link_archived', 'archived'],
    [400, 'invalid_link_category', 'category'],
    [400, 'invalid_link', 'failed'],
    [500, 'internal', 'failed'],
  ] as const) {
    const app = await start({
      'GET session': () => Response.json(session),
      'POST projects/apollo/links': () => refuse(status, code),
    })
    await app.session.verify()
    expect(await openLinks(app.api.server).add('apollo', link), code).toBe(
      expected,
    )
  }
})

it('keeps the code on search and recent items without opening other kinds as records', async () => {
  const hit = recentAnswer([recordId]).items[0]
  const other = { ...hit, kind: 'another_resource', id: 'other' }
  const response = searchAnswer('story-42')
  const app = await start({
    'GET session': () => Response.json(session),
    'GET me/recent-items': () => Response.json({ items: [other, hit] }),
    'POST search': () =>
      Response.json({
        groups: [
          { category: 'other_group', items: [other] },
          ...response.groups.map((group) => ({
            ...group,
            items: [other, ...group.items],
          })),
        ],
      }),
  })
  await app.session.verify()
  const search = openSearch(app.api.server)
  const item = { id: recordId, displayCode: 'STORY-42', projectId: 'apollo' }
  expect(await search.recent(signal)).toMatchObject([item])
  expect(await search.find('story-42', signal)).toMatchObject({
    items: [{ ...item, match: { place: 'title', ranges: [] } }],
    projects: [],
  })
})

it('names the reason why a node was not completed', async () => {
  for (const [status, code, expected] of [
    [400, 'invalid_node_action', 'invalid'],
    [409, 'node_work_time_required', 'workTime'],
    [400, 'node_work_time_required', 'workTime'],
    [409, 'node_assignee_required', 'owners'],
    [409, 'node_already_confirmed', 'confirmed'],
    [409, 'node_conclusion_unchanged', 'unchanged'],
    [409, 'stale_revision', 'stale'],
    [409, 'idempotency_key_reused', 'failed'],
    [403, 'forbidden', 'forbidden'],
    [404, 'not_found', 'gone'],
    [503, 'unavailable', 'failed'],
  ] as const) {
    const app = await start({
      'GET session': () => Response.json(session),
      [`POST projects/apollo/records/${recordId}/node-flow/nodes/plan:act`]:
        () => refuse(status, code),
    })
    await app.session.verify()
    expect(
      await openNodes(app.api.server).act(
        { projectId: 'apollo', recordId, nodeId: 'plan' },
        'key-of-the-action',
        { action: 'confirm', revision: '1'.repeat(64), attempt: 1 },
      ),
      code,
    ).toBe(expected)
  }
})

it('maps work time refusals and returns null when summary is forbidden', async () => {
  const place = {
    projectId: 'apollo',
    recordId: '01981f3e-7b52-7d3a-9c41-3f2b6a1d5e90',
  }
  const entryId = '01981f3e-0000-7d3a-9c41-000000000010'
  const basePath = `projects/${place.projectId}/records/${place.recordId}/time-entries`

  for (const [status, code, expected] of [
    [403, 'work_time_tracking_disabled', 'disabled'],
    [403, 'work_time_forbidden', 'forbidden'],
    [403, 'record_action_forbidden', 'forbidden'],
    [404, 'work_time_entry_not_found', 'gone'],
    [409, 'work_time_daily_limit_exceeded', 'dailyLimit'],
    [409, 'work_time_entry_voided', 'voided'],
    [409, 'idempotency_conflict', 'failed'],
    [409, 'stale_work_time_entry_revision', 'stale'],
    [409, 'record_archived', 'gone'],
    [409, 'a_new_conflict', 'failed'],
    [400, 'invalid_minutes', 'failed'],
    [500, 'internal', 'failed'],
  ] as const) {
    const app = await start({
      'GET session': () => Response.json(session),
      [`PUT ${basePath}/${entryId}`]: () => refuse(status, code),
    })
    await app.session.verify()
    expect(
      await openWorkTime(app.api.server).update(place, entryId, {
        revision: 1,
        workDate: '2026-12-20',
        minutes: 60,
      }),
      `${String(status)} ${code}`,
    ).toBe(expected)
    expect(tokens).toEqual([session.csrfToken])
  }

  const forbiddenSummary = await start({
    'GET session': () => Response.json(session),
    [`GET ${basePath}/summary?groupBy=member`]: () =>
      refuse(403, 'work_time_summary_forbidden'),
  })
  await forbiddenSummary.session.verify()
  expect(
    await openWorkTime(forbiddenSummary.api.server).summary(place, signal),
  ).toBeNull()

  const failedSummary = await start({
    'GET session': () => Response.json(session),
    [`GET ${basePath}/summary?groupBy=member`]: () => refuse(500, 'internal'),
  })
  await failedSummary.session.verify()
  await expect(
    openWorkTime(failedSummary.api.server).summary(place, signal),
  ).rejects.toThrow()
})
