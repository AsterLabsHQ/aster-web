import { afterEach, expect, it, vi } from 'vitest'
import { bootstrap } from '../../apps/web/src/composition'

const session = { tenantId: 'north', memberId: 'maya', csrfToken: 'token' }
const { signal } = new AbortController()
const refuse = (status: number, code = 'refused') =>
  Response.json({ code, message: '' }, { status })
const done = () => new Response(null, { status: 204 })

afterEach(() => {
  vi.unstubAllGlobals()
})
async function start(answers: Record<string, () => Response>) {
  vi.stubGlobal('fetch', (path: string, init: RequestInit) => {
    if (path === '/runtime-config.json')
      return Promise.resolve(
        Response.json({ deployment: 'private', locale: 'en' }),
      )
    const key = (init.method ?? '') + ' ' + path.slice('/open/v1/auth/'.length)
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

it('names the state of an invitation', async () => {
  for (const [answer, state] of [
    [() => refuse(404), 'gone'],
    [() => refuse(429), 'limited'],
    [() => refuse(500), 'failed'],
    [
      () =>
        Response.json({ tenantName: 'Orbit', memberName: 'Maya', login: 'm' }),
      { organization: 'Orbit', name: 'Maya', login: 'm' },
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
