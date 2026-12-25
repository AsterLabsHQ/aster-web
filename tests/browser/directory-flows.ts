import { expect, type Locator, type Page } from '@playwright/test'
import { member as me, sessionPath } from './session'

type TenantMember = {
  id: string
  kind: 'human' | 'agent'
  name: string
  active: boolean
  status: 'active' | 'suspended' | 'left'
  tenantRole: 'member' | 'admin' | 'owner'
  login: string | null
  loginActivated: boolean
  lastLoginAt: string | null
}

const firstPage = { timeout: 20_000 }
const button = (scope: Page | Locator, name: string) =>
  scope.getByRole('button', { name, exact: true })
const row = (page: Page, name: string) =>
  page.getByRole('main').getByRole('listitem').filter({ hasText: name })

function memberRecord(
  overrides: Partial<TenantMember> & Pick<TenantMember, 'id' | 'name'>,
): TenantMember {
  return {
    kind: 'human',
    active: true,
    status: 'active',
    tenantRole: 'member',
    login: overrides.id + '.user',
    loginActivated: true,
    lastLoginAt: null,
    ...overrides,
  }
}

async function serveDirectory(
  page: Page,
  initial: TenantMember[],
  options: { tenantAdmin: boolean } = { tenantAdmin: true },
) {
  let list = initial.map((one) => ({ ...one }))
  const refusals = new Map<string, { status: number; code: string }>()
  const created: { kind: string; name: string; login: string }[] = []
  let issued = 0
  let linksMayGo: Promise<unknown> = Promise.resolve()

  await page.route(sessionPath, (route) =>
    route.fulfill({ json: { ...me, tenantAdmin: options.tenantAdmin } }),
  )

  await page.route('/open/v1/tenant/members', async (route) => {
    const request = route.request()
    if (request.method() === 'GET') {
      if (!options.tenantAdmin) {
        await route.fulfill({
          status: 403,
          json: { code: 'tenant_admin_required', message: '' },
        })
        return
      }
      await route.fulfill({ json: { items: list } })
      return
    }
    expect(request.headers()['x-csrf-token']).toBe(me.csrfToken)
    const body = request.postDataJSON() as {
      kind: string
      name: string
      login: string
    }
    created.push(body)
    const refusal = refusals.get('create ' + body.login)
    refusals.delete('create ' + body.login)
    if (refusal) {
      await route.fulfill({
        status: refusal.status,
        json: { code: refusal.code, message: '' },
      })
      return
    }
    const next = memberRecord({
      id: 'new-' + String(list.length + 1),
      name: body.name,
      login: body.login,
      loginActivated: false,
    })
    list = [...list, next]
    await route.fulfill({ status: 201, json: next })
  })

  await page.route('/open/v1/tenant/members/*/*', async (route) => {
    const request = route.request()
    expect(request.headers()['x-csrf-token']).toBe(me.csrfToken)
    const parts = new URL(request.url()).pathname.split('/')
    const action = parts.at(-1) ?? ''
    const memberId = parts.at(-2) ?? ''
    const key = action + ' ' + memberId
    const refusal = refusals.get(key)
    refusals.delete(key)
    if (refusal) {
      await route.fulfill({
        status: refusal.status,
        json: { code: refusal.code, message: '' },
      })
      return
    }
    const target = list.find((one) => one.id === memberId)
    if (!target) {
      await route.fulfill({
        status: 404,
        json: { code: 'not_found', message: '' },
      })
      return
    }
    if (action === 'password-setup') {
      await linksMayGo
      issued++
      await route.fulfill({
        status: 201,
        json: {
          memberId,
          login: target.login ?? 'user',
          token: 'secret-token-' + String(issued),
          url:
            'https://aster.example/#password-setup=secret-token-' +
            String(issued),
          expiresAt: '2027-01-01T00:00:00Z',
        },
      })
      return
    }
    if (action === 'role') {
      const { role } = request.postDataJSON() as {
        role: TenantMember['tenantRole']
      }
      const next = { ...target, tenantRole: role }
      list = list.map((one) => (one.id === memberId ? next : one))
      await route.fulfill({ json: next })
      return
    }
    if (action === 'active') {
      const { active } = request.postDataJSON() as { active: boolean }
      const next: TenantMember = {
        ...target,
        active,
        status: active ? 'active' : 'suspended',
      }
      list = list.map((one) => (one.id === memberId ? next : one))
      await route.fulfill({ json: next })
      return
    }
    if (action === 'login') {
      const { login } = request.postDataJSON() as { login: string }
      const next = { ...target, login }
      list = list.map((one) => (one.id === memberId ? next : one))
      await route.fulfill({ json: next })
    }
  })

  return {
    refusals,
    created,
    // Holds the links back until somebody calls the answer.
    answerLinks: () => {
      let answer: () => void = () => undefined
      linksMayGo = new Promise<void>((resolve) => {
        answer = resolve
      })
      return () => {
        answer()
      }
    },
  }
}

async function addAndCopyLink(page: Page) {
  await page.addInitScript(() => {
    const copied: string[] = []
    Object.defineProperty(window, '__copied', { value: copied })
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        writeText: (text: string) => {
          copied.push(text)
          return Promise.resolve()
        },
      },
    })
  })
  const { refusals, created } = await serveDirectory(page, [
    memberRecord({
      id: me.memberId,
      name: me.name,
      tenantRole: 'owner',
      login: 'maya.patel',
    }),
  ])
  refusals.set('create taken.user', { status: 409, code: 'login_taken' })

  await page.goto('/', { waitUntil: 'commit' })
  await page
    .getByRole('navigation', { name: 'Main' })
    .getByRole('link', { name: 'Members' })
    .click(firstPage)
  await expect(page).toHaveURL('/members')
  await expect(page.getByRole('heading', { level: 1 })).toHaveAccessibleName(
    'Organization members',
    firstPage,
  )

  const addButton = button(page, 'Add member')
  await addButton.click()
  const dialog = page.getByRole('dialog', { name: 'Add member' })
  const nameInput = dialog.getByRole('textbox', { name: 'Name' })
  const loginInput = dialog.getByRole('textbox', { name: 'Login' })

  await nameInput.fill('Noor Haddad')
  await loginInput.fill('1bad')
  await button(dialog, 'Add').click()
  await expect(dialog).toContainText('Start with a letter (a–z)')
  await expect(loginInput).toBeFocused()

  await loginInput.fill('taken.user')
  await button(dialog, 'Add').click()
  await expect(dialog).toContainText('This login is already in use.')
  await expect(loginInput).toBeFocused()

  await loginInput.fill('  Noor.Haddad  ')
  await button(dialog, 'Add').click()

  const shareDialog = page.getByRole('dialog', {
    name: 'Send link to Noor Haddad',
  })
  const expectedUrl = 'https://aster.example/#password-setup=secret-token-1'
  const linkInput = shareDialog.getByRole('textbox', {
    name: 'Password setup link',
  })
  await expect(linkInput).toHaveValue(expectedUrl)
  await expect(linkInput).toHaveAttribute('readonly')

  await button(shareDialog, 'Copy').click()
  await expect(button(shareDialog, 'Copied')).toBeVisible()
  expect(
    await page.evaluate(
      () => (window as typeof window & { __copied: string[] }).__copied,
    ),
  ).toEqual([expectedUrl])

  await button(shareDialog, 'Done').click()
  await expect(shareDialog).toHaveCount(0)
  await expect(addButton).toBeFocused()
  await expect(row(page, 'Noor Haddad')).toContainText('noor.haddad')
  await expect(row(page, 'Noor Haddad')).toContainText('Not activated')
  expect(created).toEqual([
    { kind: 'human', name: 'Noor Haddad', login: 'taken.user' },
    { kind: 'human', name: 'Noor Haddad', login: 'noor.haddad' },
  ])
}

async function rolesAndActivation(page: Page) {
  const { refusals } = await serveDirectory(page, [
    memberRecord({
      id: me.memberId,
      name: me.name,
      tenantRole: 'owner',
      login: 'maya.patel',
    }),
    memberRecord({
      id: 'liam',
      name: 'Liam Chen',
      tenantRole: 'admin',
      login: 'liam.chen',
    }),
    memberRecord({
      id: 'rosa',
      name: 'Rosa Lind',
      tenantRole: 'member',
      login: 'rosa.lind',
    }),
    memberRecord({
      id: 'bot',
      kind: 'agent',
      name: 'Triage Bot',
      tenantRole: 'member',
      login: null,
      loginActivated: false,
    }),
    memberRecord({
      id: 'former',
      name: 'Former User',
      active: false,
      status: 'left',
      tenantRole: 'member',
      login: 'former.user',
    }),
  ])

  await page.goto('/members', { waitUntil: 'commit' })
  await expect(page.getByRole('heading', { level: 1 })).toHaveAccessibleName(
    'Organization members',
    firstPage,
  )
  await expect(row(page, 'Triage Bot')).toContainText('Agent')
  await expect(row(page, 'Former User')).toContainText('Left')
  await expect(
    page.getByRole('button', { name: 'Role of Former User' }),
  ).toHaveCount(0)
  await expect(
    page.getByRole('button', { name: 'Actions for Former User' }),
  ).toHaveCount(0)

  // Owner changes Liam's role.
  await page.getByRole('button', { name: 'Role of Liam Chen' }).click()
  await page.getByRole('menuitemradio', { name: 'Member', exact: true }).click()
  await expect(row(page, 'Liam Chen')).toContainText('Member')

  // Deactivating Liam is refused because he is the last project admin.
  refusals.set('active liam', { status: 409, code: 'last_project_admin' })
  await button(page, 'Actions for Liam Chen').click()
  await page.getByRole('menuitem', { name: 'Deactivate' }).click()
  const confirmLiam = page.getByRole('alertdialog', {
    name: 'Deactivate Liam Chen?',
  })
  await button(confirmLiam, 'Deactivate').click()
  await expect(row(page, 'Liam Chen').getByRole('alert')).toHaveText(
    'This person is the only administrator of a project. Assign another first.',
  )
  await expect(row(page, 'Liam Chen')).not.toContainText('Deactivated')

  // Deactivating Rosa succeeds, then activating her back succeeds.
  await button(page, 'Actions for Rosa Lind').click()
  await page.getByRole('menuitem', { name: 'Deactivate' }).click()
  const confirmRosa = page.getByRole('alertdialog', {
    name: 'Deactivate Rosa Lind?',
  })
  await button(confirmRosa, 'Deactivate').click()
  await expect(row(page, 'Rosa Lind')).toContainText('Deactivated')

  await button(page, 'Actions for Rosa Lind').click()
  await page.getByRole('menuitem', { name: 'Activate' }).click()
  await expect(row(page, 'Rosa Lind')).not.toContainText('Deactivated')
  // The row moved up with the focus.
  await expect(button(page, 'Actions for Rosa Lind')).toBeFocused()

  // An owner who steps down keeps the place in the list.
  const ownRole = page.getByRole('button', { name: 'Role of Maya Patel' })
  await ownRole.click()
  await page.getByRole('menuitemradio', { name: 'Administrator' }).click()
  const confirmSelf = page.getByRole('alertdialog', {
    name: 'Change your own role?',
  })
  await button(confirmSelf, 'Change role').click()
  await expect(ownRole).toHaveCount(0)
  await expect(button(page, 'Actions for Maya Patel')).toBeFocused()
}

async function linksAndLogins(page: Page) {
  const { refusals, answerLinks } = await serveDirectory(page, [
    memberRecord({
      id: me.memberId,
      name: me.name,
      tenantRole: 'admin',
      login: 'maya.patel',
    }),
    memberRecord({ id: 'liam', name: 'Liam Chen', loginActivated: false }),
    memberRecord({ id: 'rosa', name: 'Rosa Lind' }),
    memberRecord({
      id: 'sam',
      name: 'Sam Ortiz',
      active: false,
      status: 'suspended',
    }),
  ])
  await page.goto('/members', { waitUntil: 'commit' })
  const actions = (name: string) => button(page, 'Actions for ' + name)
  const item = (name: string) =>
    page.getByRole('menuitem', { name, exact: true })

  // The server changes the login of active members only.
  await actions('Sam Ortiz').click(firstPage)
  await expect(item('Activate')).toBeVisible()
  await expect(item('Change login')).toHaveCount(0)
  await page.keyboard.press('Escape')

  // A new link ends the one before, so it asks first. The first try fails.
  refusals.set('password-setup liam', { status: 500, code: 'internal' })
  await actions('Liam Chen').click()
  await item('New invite link').click()
  await button(
    page.getByRole('alertdialog', {
      name: 'Create a new invite link for Liam Chen?',
    }),
    'Create link',
  ).click()
  const liam = page.getByRole('dialog', { name: 'Send link to Liam Chen' })
  await expect(liam.getByRole('alert')).toContainText(
    'Couldn’t create the link',
  )
  const link = liam.getByRole('textbox', { name: 'Password setup link' })
  // Nobody can leave while the link is on its way.
  const answer = answerLinks()
  await button(liam, 'Try again').click()
  await expect(button(liam, 'Creating link…')).toBeVisible()
  await page.keyboard.press('Escape')
  answer()
  await expect(link).toHaveValue(/secret-token-1$/)
  await expect(button(liam, 'Copy')).toBeFocused()
  await link.press('Enter')
  await expect(link).toBeVisible()

  // The next member never sees it, however fast the other dialog comes.
  await button(liam, 'Done').click()
  await expect(actions('Liam Chen')).toBeFocused()
  const next = answerLinks()
  await actions('Rosa Lind').click()
  await item('Reset password').click()
  await button(
    page.getByRole('alertdialog', { name: 'Reset the password of Rosa Lind?' }),
    'Create link',
  ).click()
  const rosa = page.getByRole('dialog', { name: 'Send link to Rosa Lind' })
  await expect(rosa).toBeVisible()
  await expect(rosa.getByRole('textbox')).toHaveCount(0)
  next()
  await expect(rosa.getByRole('textbox')).toHaveValue(/secret-token-2$/)
  await button(rosa, 'Done').click()

  await actions('Rosa Lind').click()
  await item('Change login').click()
  const login = page.getByRole('dialog', { name: 'Change login' })
  await login.getByRole('textbox', { name: 'Login' }).fill('rosa')
  await button(login, 'Save').click()
  await expect(login).toHaveCount(0)
  await expect(row(page, 'Rosa Lind')).toContainText('rosa')
  await expect(row(page, 'Rosa Lind')).not.toContainText('rosa.user')
  await expect(actions('Rosa Lind')).toBeFocused()

  // Somebody took the rights away. The entry goes with the page.
  await page.route('/open/v1/tenant/members', (route) =>
    route.fulfill({
      status: 403,
      json: { code: 'tenant_admin_required', message: '' },
    }),
  )
  await page.route(sessionPath, (route) =>
    route.fulfill({ json: { ...me, tenantAdmin: false } }),
  )
  refusals.set('active rosa', { status: 403, code: 'tenant_admin_required' })
  await actions('Rosa Lind').click()
  await item('Deactivate').click()
  await button(page.getByRole('alertdialog'), 'Deactivate').click()
  await expect(page.getByRole('main')).toContainText(
    'This page isn’t available',
  )
  await expect(
    page
      .getByRole('navigation', { name: 'Main' })
      .getByRole('link', { name: 'Members' }),
  ).toHaveCount(0)
}

async function accessLevels(page: Page) {
  // Admin (not owner) sees the directory without role selectors.
  await serveDirectory(
    page,
    [
      memberRecord({
        id: me.memberId,
        name: me.name,
        tenantRole: 'admin',
        login: 'maya.patel',
      }),
      memberRecord({
        id: 'liam',
        name: 'Liam Chen',
        tenantRole: 'member',
        login: 'liam.chen',
      }),
    ],
    { tenantAdmin: true },
  )
  await page.goto('/members', { waitUntil: 'commit' })
  await expect(row(page, 'Liam Chen')).toBeVisible(firstPage)
  await expect(
    page.getByRole('button', { name: 'Role of Liam Chen' }),
  ).toHaveCount(0)
  await expect(button(page, 'Actions for Liam Chen')).toBeVisible()

  // Regular member sees no rail entry and is blocked when opening /members directly.
  await page.route(sessionPath, (route) =>
    route.fulfill({ json: { ...me, tenantAdmin: false } }),
  )
  await page.goto('/', { waitUntil: 'commit' })
  await expect(
    page
      .getByRole('navigation', { name: 'Main' })
      .getByRole('link', { name: 'Spaces' }),
  ).toBeVisible(firstPage)
  await expect(
    page
      .getByRole('navigation', { name: 'Main' })
      .getByRole('link', { name: 'Members' }),
  ).toHaveCount(0)

  await page.goto('/members', { waitUntil: 'commit' })
  await expect(page.getByRole('main')).toContainText(
    'This page isn’t available',
    firstPage,
  )
  await expect(button(page, 'Add member')).toHaveCount(0)
}

export const directoryFlows = [
  [
    'an administrator adds a member and copies the setup link',
    'admin',
    addAndCopyLink,
  ],
  [
    'an owner changes roles and toggles member activation',
    'admin',
    rolesAndActivation,
  ],
  ['each member gets a link and a login of their own', 'admin', linksAndLogins],
  [
    'admins see read-only roles and members have no directory access',
    'admin',
    accessLevels,
  ],
] as const
