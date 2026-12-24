import { afterEach, expect, it, vi } from 'vitest'
import { bootstrap } from '../../apps/web/src/composition'
import {
  invitation,
  member as session,
  modules,
  projects,
  spaces,
  types,
} from '../browser/session'

const { signal } = new AbortController()
const refuse = (status: number, code = 'refused') =>
  Response.json({ code, message: '' }, { status })
const done = () => new Response(null, { status: 204 })

afterEach(() => {
  vi.unstubAllGlobals()
})
let tokens: (string | null)[] = []
async function start(answers: Record<string, () => Response>) {
  tokens = []
  vi.stubGlobal('fetch', (path: string, init: RequestInit) => {
    if (path === '/runtime-config.json')
      return Promise.resolve(
        Response.json({ deployment: 'private', locale: 'en' }),
      )
    if (init.method === 'DELETE')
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
    [() => refuse(403, 'member_identity_not_bound'), 'notMember'],
    [() => refuse(403), 'failed'],
    [() => refuse(429), 'limited'],
    [() => refuse(500), 'failed'],
    [() => refuse(500, 'member_identity_not_bound'), 'failed'],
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
      Response.json({ project, role: 'viewer', types, modules }),
  }
  const { api } = await start(answers)
  expect(await api.spaces.readWorkspace('apollo', signal)).toEqual({
    project,
    role: 'viewer',
    types,
    modules,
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
  const id = '01981f3e-7b52-7d3a-9c41-3f2b6a1d5e90'
  expect(await api.records.locate(question, id, signal)).toBe(31)
  const first = { offset: 0, limit: 100 }
  expect(await api.records.query(question, first, signal)).toEqual({
    items: [],
    total: 240,
    configRevision: 7,
  })
  // The item does not belong to the answer, and the count is missing.
  answers[query] = () => Response.json({ configRevision: 7, items: [] })
  expect(await api.records.locate(question, id, signal)).toBeNull()
  await expect(api.records.query(question, first, signal)).rejects.toThrow(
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
    previewHash: 'a'.repeat(64),
    items: [{ allowed: true }, { allowed: true }],
  }
  const done = { items: [{ id, revision: next }] }
  const answers = {
    'GET session': () => Response.json(session),
    [batch + 'update:preview']: answer('check', allowed),
    [batch + 'update:apply']: answer('change', done),
    [batch + 'transition:preview']: answer('check move', allowed),
    [batch + 'transition:apply']: answer('move', done),
  }
  const { api, session: current } = await start(answers)
  await current.verify()
  const edit = { recordId: id, revision, change: { title: 'New' } }
  const move = { recordId: id, revision, change: { status: 'doing' } }
  const change = (
    edits: {
      recordId: string
      revision: string
      change: { title?: string; status?: string }
    }[],
  ) => api.records.changeAll('apollo', 1, edits)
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
      items: [{ allowed: true }, { allowed: false, code }],
    })
    expect(await change([edit]), code).toBe(refusal)
  }
  // The reason can lie in a field alone, and an old list matters more than any other one.
  const refuse = (...items: object[]) => {
    answers[batch + 'update:preview'] = answer('check', {
      items: items.map((item) => ({ allowed: false, ...item })),
    })
  }
  refuse({ fieldErrors: [{ code: 'field_write_forbidden' }] })
  expect(await change([edit])).toBe('forbidden')
  refuse({ code: 'invalid_value' }, { code: 'stale_revision' })
  expect(await change([edit, edit])).toBe('stale')
  // A refused check sends no change.
  expect(new Set(sent)).toEqual(new Set(['check']))
})
