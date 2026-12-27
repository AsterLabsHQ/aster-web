import { readFileSync } from 'node:fs'
import { expect, test, type Page, type Request } from '@playwright/test'
import { organizationFlows } from './organization-flows'
import { workCalendarFlows } from './work-calendar-flows'
import { memberHoursFlows } from './member-hours-flows'
import { invitationFlows } from './invitation-flows'
import { accountFlows } from './account-flows'
import { accessFlows } from './access-flows'
import { auditFlows } from './audit-flows'
import { createFlows } from './create-flows'
import { boardFlows } from './board-flows'
import { listFlows } from './list-flows'
import { viewFlows } from './view-flows'
import { directoryFlows } from './directory-flows'
import { developmentFlows } from './development-flows'
import { groupFlows } from './group-flows'
import { linkFlows } from './link-flows'
import { liveFlows } from './live-flows'
import { completionFlows } from './completion-flows'
import { fieldLooksFlows } from './field-looks-flows'
import { workflowSelectionFlows } from './workflow-selection-flows'
import { nodeFlows } from './node-flows'
import { panoramaFlows } from './panorama-flows'
import { inboxFlows } from './inbox-flows'
import { memberFlows } from './member-flows'
import { handoverFlows } from './handover-flows'
import { myTimeFlows } from './my-time-flows'
import { myWorkFlows } from './my-work-flows'
import { metricFlows } from './metric-flows'
import { sprintFlows } from './sprint-flows'
import { passwordFlows } from './password-flows'
import { reportUnfinished } from './unfinished'
import { peopleFlows } from './people-flows'
import { placeFlows } from './place-flows'
import { projectBasicsFlows } from './project-basics-flows'
import { projectSettingsFlows } from './project-settings-flows'
import { channelFlows } from './channel-flows'
import { automationScheduleFlows } from './automation-schedule-flows'
import { automationFlows } from './automation-flows'
import { recordFlows } from './record-flows'
import { commentFlows } from './comment-flows'
import { fileFlows } from './file-flows'
import { lifecycleFlows } from './lifecycle-flows'
import { itemCommandFlows } from './item-command-flows'
import { exportFlows } from './export-flows'
import { bulkFlows } from './bulk-flows'
import { quickFlows } from './quick-flows'
import { importFlows } from './import-flows'
import { itemMoveFlows } from './item-move-flows'
import { recycleFlows } from './recycle-flows'
import { searchFlows } from './search-flows'
import { settingsFlows } from './settings-flows'
import { timeFlows } from './time-flows'
import {
  invitation,
  member,
  serveSpaces,
  noContent,
  sessionPath,
  setLook,
  spaces,
} from './session'

function assetPaths() {
  const { initial, deferred } = JSON.parse(
    readFileSync('artifacts/shell.json', 'utf8'),
  ) as { initial: string[]; deferred: string[] }
  function script(files: string[]) {
    // Both parts share the small runtime of the bundler.
    const scripts = files.filter(
      (file) => file.endsWith('.js') && !file.includes('/rolldown-runtime-'),
    )
    const [path] = scripts
    if (path === undefined || path === '' || scripts.length !== 1)
      throw Error('Expected one script per phase')
    return '/' + path
  }
  return { entry: script(initial), frame: script(deferred) }
}
const configPath = '/runtime-config.json'
const refusal = (code: string) => ({ json: { code, message: code } })

async function response(page: Page, path: string, status: number) {
  const result = await page.waitForResponse(path)
  expect(result.status(), path).toBe(status)
  // A rejected module may be discarded after headers, before a body is consumed.
  if (result.ok()) expect(await result.finished(), path).toBeNull()
}

// Module MIME checks may abort a non-JS response without a response event.
function settled(page: Page, url: string) {
  return new Promise<Request>((resolve, reject) => {
    function cleanup() {
      page.off('requestfinished', done)
      page.off('requestfailed', done)
      page.off('close', closed)
    }
    function done(request: Request) {
      if (request.url() !== url) return
      cleanup()
      resolve(request)
    }
    function closed() {
      cleanup()
      reject(new Error('Page closed before request settled: ' + url))
    }
    page.on('requestfinished', done)
    page.on('requestfailed', done)
    page.on('close', closed)
  })
}

async function prepare(
  page: Page,
  options: {
    missing?: boolean
    role?: string
    locale?: 'zh-CN'
    hold?: Promise<void>
    signedOut?: boolean
  } = {},
) {
  const { frame } = assetPaths()
  const requests = { documents: 0, configs: 0, frame: 0 }
  page.on('request', (request) => {
    if (request.isNavigationRequest()) requests.documents++
    if (new URL(request.url()).pathname === frame) requests.frame++
  })
  let open = options.signedOut !== true
  await page.route(sessionPath, async (route) => {
    const request = route.request()
    if (request.method() === 'POST') {
      const { login, password } = request.postDataJSON() as Record<
        string,
        string
      >
      open = login === 'maya.patel' && password === 'correct horse'
      if (open) await noContent(route)
      else
        await route.fulfill({
          status: 401,
          ...refusal('invalid_login_credentials'),
        })
    } else if (!open)
      await route.fulfill({ status: 401, ...refusal('unauthenticated') })
    else if (request.method() === 'DELETE') {
      expect(request.headers()['x-csrf-token']).toBe(member.csrfToken)
      open = false
      await noContent(route)
    } else await route.fulfill({ json: member })
  })
  await serveSpaces(page, () => open, options.role)
  await page.route(configPath, async (route) => {
    requests.configs++
    if (options.hold) await options.hold
    if (options.missing === true && requests.documents === 1)
      await route.fulfill({ status: 404 })
    else
      await route.fulfill({
        json: { locale: options.locale ?? 'en', deployment: 'private' },
      })
  })
  return requests
}

async function open(page: Page, path = '/', configStatus = 200) {
  await Promise.all([
    response(page, path, 200),
    response(page, configPath, configStatus),
    page.goto(path, { waitUntil: 'commit' }),
  ])
}

for (const [path, status] of [
  ['/s/a/p/b/v/c?ticket=private', '400'],
  ['/s/a/p/b/v/c?record=1&record=2', '400'],
  ['/s/a/p/b/r/not-an-item', '400'],
  ['/missing', '404'],
] as const) {
  test('deep link ' + path, async ({ page }) => {
    const logs: string[] = []
    page.on('console', (entry) => logs.push(entry.text()))
    const requests = await prepare(
      page,
      status === '404' ? { locale: 'zh-CN' } : {},
    )
    await open(page, path)
    const alert = page.getByRole('alert')
    await expect(alert).toContainText(status)
    await expect(page).toHaveTitle(await alert.innerText())
    if (status === '404') await expect(page).toHaveTitle('404 · 找不到此页面。')
    if (status === '400') expect(new URL(page.url()).search).toBe('')
    expect(requests).toEqual({ documents: 1, configs: 1, frame: 0 })
    expect(logs.join(' ')).not.toContain('ticket=private')
  })
}

const heading = (page: Page) => page.getByRole('heading', { level: 1 })
async function fillSignIn(page: Page, password: string) {
  await page.getByRole('textbox', { name: 'Account' }).fill('maya.patel')
  await page.getByLabel('Password', { exact: true }).fill(password)
  await page.keyboard.press('Enter')
}

test('sign-in opens the requested address and sign-out leaves it', async ({
  page,
}) => {
  await prepare(page, { signedOut: true })
  await page.route('/open/v1/projects/apollo/views/c', (route) =>
    route.fulfill({
      status: 404,
      json: { code: 'view_not_found', message: '' },
    }),
  )
  const address =
    '/s/design/p/apollo/v/c?record=01981f3e-7b52-7d3a-9c41-3f2b6a1d5e90'
  await open(page, address)
  await expect(heading(page)).toHaveAccessibleName('Sign in to Aster')
  await expect(page).toHaveTitle('Sign in to Aster')

  await fillSignIn(page, 'wrong')
  await expect(page.getByRole('alert')).toHaveText(
    'The account or password is not correct.',
  )
  await fillSignIn(page, 'correct horse')
  await expect(heading(page)).toHaveAccessibleName('Apollo')
  const { pathname, search } = new URL(page.url())
  expect(pathname + search).toBe(address)

  await page.goto('/')
  await expect(heading(page)).toHaveAccessibleName('Spaces')
  await page.route(
    sessionPath,
    (route) => route.abort('internetdisconnected'),
    {
      times: 1,
    },
  )
  const account = page.getByRole('button', { name: member.name })
  const leave = page.getByRole('menuitem', { name: 'Sign out' })
  await account.click()
  await leave.click()
  const notice = page.getByRole('region', { name: 'Notifications' })
  await expect(notice).toContainText('Couldn’t sign out')
  await expect(heading(page)).toHaveAccessibleName('Spaces')
  await notice.locator('button', { hasText: 'Try again' }).click()
  await expect(heading(page)).toHaveAccessibleName('Sign in to Aster')
})

test('spaces and projects lead to each other', async ({ page }) => {
  const requests = await prepare(page)
  await open(page)
  await expect(heading(page)).toHaveAccessibleName('Spaces')
  await expect(page).toHaveTitle('Spaces')
  const main = page.getByRole('main')
  const sidebar = page.getByRole('navigation', { name: 'Space navigation' })
  await expect(sidebar).toBeHidden()
  await expect(page.getByRole('separator')).toHaveCount(0)

  await main.getByRole('link', { name: 'Design' }).click()
  await expect(heading(page)).toHaveAccessibleName('Design')
  await expect(page).toHaveTitle('Design')
  expect(new URL(page.url()).pathname).toBe('/s/design')
  await expect(main.getByRole('link')).toHaveText(['Apollo', 'Voyager'])
  // The schedule, members, groups, channels, settings and two projects.
  await expect(sidebar.getByRole('link')).toHaveCount(7)
  await expect(sidebar.getByRole('link', { name: 'Groups' })).toHaveAttribute(
    'href',
    '/s/design/groups',
  )
  await expect(sidebar.getByRole('link', { name: 'Channels' })).toHaveAttribute(
    'href',
    '/s/design/channels',
  )

  await sidebar.getByRole('link', { name: 'Apollo' }).click()
  await expect(heading(page)).toHaveAccessibleName('Apollo')
  expect(new URL(page.url()).pathname).toBe('/s/design/p/apollo')
  await expect(sidebar.getByRole('link', { name: 'Apollo' })).toHaveAttribute(
    'aria-current',
    'page',
  )
  await expect(main.getByRole('listitem')).toHaveText(['Story', 'Task'])

  await sidebar.getByRole('button', { name: /Design/ }).click()
  await page.getByRole('menuitemradio', { name: 'Studio' }).click()
  await expect(heading(page)).toHaveAccessibleName('Studio')
  await expect(main.getByRole('link')).toHaveText(['Trailer'])
  await main.getByRole('link').click()
  await expect(heading(page)).toHaveAccessibleName('Trailer')
  await page.goBack()
  await expect(heading(page)).toHaveAccessibleName('Studio')
  await page.goBack()
  await expect(heading(page)).toHaveAccessibleName('Apollo')
  expect(requests.documents).toBe(1)
})

test('a place that is not there says so', async ({ page }) => {
  await prepare(page)
  await page.route('/open/v1/*/nowhere/access-availability', (route) =>
    route.fulfill({
      status: 404,
      ...refusal(
        route.request().url().includes('/spaces/')
          ? 'space_access_request_unavailable'
          : 'project_not_found',
      ),
    }),
  )
  await page.route('/open/v1/projects/*/workspace', (route) =>
    route.fulfill({ status: 404, ...refusal('not_found') }),
  )
  for (const [path, title] of [
    ['/s/nowhere', 'Space not available'],
    ['/s/design/p/nowhere', 'Project not available'],
  ] as const) {
    await page.goto(path)
    await expect(heading(page)).toHaveAccessibleName(title)
    await expect(page).toHaveTitle(title)
  }
  await page.getByRole('main').getByRole('button').click()
  await expect(heading(page)).toHaveAccessibleName('Spaces')
})

reportUnfinished()

for (const [name, role, run] of [
  ...recordFlows,
  ...commentFlows,
  ...fileFlows,
  ...lifecycleFlows,
  ...itemCommandFlows,
  ...exportFlows,
  ...bulkFlows,
  ...quickFlows,
  ...importFlows,
  ...itemMoveFlows,
  ...timeFlows,
  ...peopleFlows,
  ...createFlows,
  ...listFlows,
  ...viewFlows,
  ...boardFlows,
  ...placeFlows,
  ...memberFlows,
  ...handoverFlows,
  ...accessFlows,
  ...settingsFlows,
  ...groupFlows,
  ...projectSettingsFlows,
  ...fieldLooksFlows,
  ...workflowSelectionFlows,
  ...completionFlows,
  ...automationFlows,
  ...channelFlows,
  ...automationScheduleFlows,
  ...projectBasicsFlows,
  ...auditFlows,
  ...directoryFlows,
  ...organizationFlows,
  ...workCalendarFlows,
  ...memberHoursFlows,
  ...invitationFlows,
  ...linkFlows,
  ...liveFlows,
  ...developmentFlows,
  ...nodeFlows,
  ...recycleFlows,
  ...inboxFlows,
  ...panoramaFlows,
  ...myWorkFlows,
  ...myTimeFlows,
  ...metricFlows,
  ...sprintFlows,
  ...searchFlows,
  ...passwordFlows,
  ...accountFlows,
])
  test(name, async ({ page }) => {
    await prepare(page, { role })
    await run(page)
  })

test('the focus follows to the next page', async ({ page }) => {
  await prepare(page)
  await open(page)
  const main = page.getByRole('main')
  await main.getByRole('link', { name: 'Design' }).press('Enter')
  await expect(heading(page)).toHaveAccessibleName('Design')
  await expect(main).toBeFocused()
  const sidebar = page.getByRole('navigation', { name: 'Space navigation' })
  const link = sidebar.getByRole('link', { name: 'Apollo' })
  await link.press('Enter')
  await expect(heading(page)).toHaveAccessibleName('Apollo')
  await expect(link).toBeFocused()

  // On a small screen, the sidebar never comes back on its own.
  await page.setViewportSize({ width: 700, height: 600 })
  const button = page.getByRole('button', { name: 'Open sidebar' })
  const drawer = page.getByRole('dialog')
  await button.click()
  await expect(drawer).toBeVisible()
  await page.goBack()
  await expect(heading(page)).toHaveAccessibleName('Design')
  await expect(drawer).toHaveCount(0)
  await page.goForward()
  await expect(heading(page)).toHaveAccessibleName('Apollo')
  await expect(drawer).toHaveCount(0)
  await button.click()
  await expect(drawer).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(button).toBeFocused()
  await page.goBack()
  await expect(heading(page)).toHaveAccessibleName('Design')
  await main.getByRole('link', { name: 'Voyager' }).press('Enter')
  await expect(heading(page)).toHaveAccessibleName('Voyager')
  await expect(main).toBeFocused()
})

test('a page that fails leaves the frame around it', async ({ page }) => {
  await prepare(page)
  await open(page, '/s/design')
  await expect(heading(page)).toHaveAccessibleName('Design')
  await page.evaluate(() => {
    history.pushState(null, '', '/s/design?ticket=x')
  })
  const title = 'Couldn’t load this page'
  await expect(heading(page)).toHaveAccessibleName(title)
  await expect(page).toHaveTitle(title)
  const main = page.getByRole('main')
  await expect(main).toContainText('Invalid workspace link')
  await expect(main.getByRole('button')).toHaveCount(0)
  await page.getByRole('link', { name: 'Voyager' }).click()
  await expect(heading(page)).toHaveAccessibleName('Voyager')
})

test('a sidebar without projects can ask again', async ({ page }) => {
  await prepare(page)
  let broken = true
  for (const path of ['/open/v1/spaces', '/open/v1/projects'])
    await page.route(path, (route) =>
      broken
        ? route.fulfill({ status: 503, ...refusal('unavailable') })
        : route.fallback(),
    )
  await open(page, '/s/design/p/apollo')
  await expect(heading(page)).toHaveAccessibleName('Apollo')
  const sidebar = page.getByRole('navigation', { name: 'Space navigation' })
  await expect(sidebar).toContainText('Couldn’t load projects')
  broken = false
  await sidebar.getByRole('button', { name: 'Try again' }).click()
  // The schedule, members, groups, channels, settings and two projects.
  await expect(sidebar.getByRole('link')).toHaveCount(7)
  await expect(sidebar.getByRole('link', { name: 'Groups' })).toHaveAttribute(
    'href',
    '/s/design/groups',
  )
  await expect(sidebar.getByRole('link', { name: 'Channels' })).toHaveAttribute(
    'href',
    '/s/design/channels',
  )
  await expect(sidebar.getByRole('button', { name: /Design/ })).toBeVisible()
})

test('a page without an answer can ask again', async ({ page }) => {
  await prepare(page)
  await page.route(
    '/open/v1/spaces',
    (route) => route.fulfill({ status: 503, ...refusal('unavailable') }),
    { times: 1 },
  )
  await open(page)
  const main = page.getByRole('main')
  await expect(main).toContainText('Couldn’t load this page')
  await main.getByRole('button', { name: 'Try again' }).click()
  await expect(main.getByRole('link')).toHaveCount(spaces.length)

  // What it is called is not known either.
  await page.route('/open/v1/projects/*/workspace', (route) =>
    route.fulfill({ status: 503, ...refusal('unavailable') }),
  )
  await page.goto('/s/design/p/unlisted')
  await expect(main).toContainText('Couldn’t load this page', {
    timeout: 20_000,
  })
  await expect(heading(page)).toHaveAccessibleName('Project')
  await expect(page).toHaveTitle('Project')
})

test('a session that ended leads to the sign-in', async ({ page }) => {
  await prepare(page)
  await open(page)
  await expect(heading(page)).toHaveAccessibleName('Spaces')
  await page.route(sessionPath, (route) =>
    route.fulfill({ status: 401, ...refusal('unauthenticated') }),
  )
  await page.route('/open/v1/projects', (route) =>
    route.fulfill({ status: 401, ...refusal('unauthenticated') }),
  )
  await page.getByRole('main').getByRole('link', { name: 'Design' }).click()
  await expect(heading(page)).toHaveAccessibleName('Sign in to Aster')
})

test('a session without an answer can be checked again', async ({ page }) => {
  await prepare(page)
  await page.route(
    sessionPath,
    (route) => route.fulfill({ status: 503, ...refusal('unavailable') }),
    { times: 1 },
  )
  await open(page)
  await expect(page.getByRole('alert')).toContainText(
    'Couldn’t check your sign-in',
  )
  const retry = page.getByRole('button', { name: 'Try again' })
  await expect(retry).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(heading(page)).toHaveAccessibleName('Spaces')
})

test('an invitation sets the password and signs in', async ({ page }) => {
  const logs: string[] = []
  page.on('console', (entry) => logs.push(entry.text()))
  await prepare(page)
  const setup = '/open/v1/auth/password-setup:'
  const used = new Set<string>()
  const token = (request: Request) =>
    (request.postDataJSON() as { token: string }).token
  await page.route(setup + 'inspect', (route) =>
    used.has(token(route.request()))
      ? route.fulfill({ status: 404, ...refusal('invalid_password_setup') })
      : route.fulfill({
          json: invitation,
        }),
  )
  await page.route(setup + 'complete', (route) => {
    expect(route.request().postDataJSON()).toEqual({
      token: 'secret/one+1',
      password: 'correct horse',
    })
    used.add('secret/one+1')
    return noContent(route)
  })
  const link = '/#password-setup=secret%2Fone%2B1'
  await page.goto(link)
  await expect(heading(page)).toHaveAccessibleName('Welcome, Maya Patel')
  await expect(page).toHaveTitle('Invitation')
  expect(new URL(page.url()).hash).toBe('')
  await page.getByLabel('New password', { exact: true }).fill('correct horse')
  await page.keyboard.press('Enter')
  await expect(heading(page)).toHaveAccessibleName('Spaces')

  // The same link in the open tab changes only the fragment.
  await page.evaluate((next) => {
    location.href = next
  }, link)
  await expect(heading(page)).toHaveAccessibleName(
    'This invitation no longer works',
  )
  await expect(page).toHaveTitle('This invitation no longer works')
  expect(new URL(page.url()).hash).toBe('')
  await page.getByRole('button', { name: 'Go to sign-in' }).click()
  await expect(heading(page)).toHaveAccessibleName('Spaces')
  expect(logs.join(' ')).not.toContain('secret')
})

test('a wrong link in the open tab leaves no token in the address', async ({
  page,
}) => {
  await prepare(page)
  await open(page)
  await expect(heading(page)).toHaveAccessibleName('Spaces')
  await page.evaluate(() => {
    location.href = '/#password-setup=secret&source=mail'
  })
  await expect(heading(page)).toContainText('400')
  expect(new URL(page.url()).hash).toBe('')
})

async function offline(page: Page) {
  const { frame } = assetPaths()
  await page.route(frame, (route) => route.abort('internetdisconnected'), {
    times: 1,
  })
  const [request] = await Promise.all([
    page.waitForEvent(
      'requestfailed',
      (r) => new URL(r.url()).pathname === frame,
    ),
    open(page),
  ])
  expect(request.failure()?.errorText).toBeTruthy()
}

test('missing runtime configuration stops startup', async ({ page }) => {
  const requests = await prepare(page, { missing: true })
  await open(page, '/', 404)
  await expect(page.getByRole('alert')).toHaveText(
    'Runtime configuration unavailable.',
  )
  await expect(page).toHaveTitle('Runtime configuration unavailable.')
  await expect(page.getByRole('heading')).toHaveCount(1)
  await expect(page.getByRole('button', { name: 'Reload page' })).toBeVisible()
  expect(requests).toEqual({ documents: 1, configs: 1, frame: 0 })
})

for (const cause of ['missing configuration', 'offline import']) {
  test('reload after ' + cause, async ({ page }) => {
    const missing = cause === 'missing configuration'
    const requests = await prepare(page, { missing })
    const failures: string[] = []
    page.on('requestfailed', (r) => failures.push(new URL(r.url()).pathname))
    if (missing) await open(page, '/', 404)
    else await offline(page)
    await expect(page.getByRole('alert')).toBeVisible()
    expect(requests).toEqual({
      documents: 1,
      configs: 1,
      frame: missing ? 0 : 1,
    })
    const { frame } = assetPaths()
    await Promise.all([
      response(page, '/', 200),
      response(page, configPath, 200),
      response(page, frame, 200),
      page.getByRole('button', { name: 'Reload page' }).click(),
    ])
    await expect(page.getByRole('heading', { name: 'Spaces' })).toBeVisible()
    await expect(page).toHaveTitle('Spaces')
    expect(requests).toEqual({
      documents: 2,
      configs: 2,
      frame: missing ? 1 : 2,
    })
    expect(failures.filter((path) => path === frame)).toEqual(
      missing ? [] : [frame],
    )
  })
}

test('a language that cannot load says so in its own words', async ({
  page,
}) => {
  const { languages } = JSON.parse(
    readFileSync('artifacts/shell.json', 'utf8'),
  ) as { languages: Record<'en' | 'zh-CN', string> }
  const others: string[] = []
  page.on('request', (request) => {
    if (request.url().endsWith(languages.en)) others.push(request.url())
  })
  await prepare(page)
  await page.route('**' + configPath, (route) =>
    route.fulfill({ json: { locale: 'zh-CN', deployment: 'cloud' } }),
  )
  const chinese = '**/' + languages['zh-CN']
  await page.route(chinese, (route) => route.abort())
  await page.goto('/')
  const message = '无法加载工作区。请保存草稿后再刷新页面。'
  await expect(page.getByRole('alert')).toHaveText(message)
  await expect(page).toHaveTitle(message)
  await expect(page.locator('html')).toHaveAttribute('lang', 'zh-CN')
  await page.unroute(chinese)
  await page.getByRole('button', { name: '刷新页面' }).click()
  await expect(page.getByRole('heading', { name: '空间' })).toBeVisible()
  // Nobody loads a language that they do not read.
  expect(others).toEqual([])
})

test('a page waits for its texts, and the ones before do not', async ({
  page,
}) => {
  const { later } = JSON.parse(
    readFileSync('artifacts/shell.json', 'utf8'),
  ) as {
    later: { items: { en: string } }
  }
  const texts = '**/' + later.items.en
  let answer!: () => void
  const held = new Promise<void>((resolve) => {
    answer = resolve
  })
  await prepare(page)
  await page.route(texts, async (route) => {
    await held
    await route.continue()
  })
  await open(page)
  await page.getByRole('link', { name: 'Inbox' }).click()
  await expect(page.getByRole('main')).toContainText('Loading…')
  answer()
  await expect(heading(page)).toHaveAccessibleName('Inbox')
  await expect(page.getByRole('tab', { name: 'Unread' })).toBeVisible()

  // When they do not come, the page says so and the frame stays.
  await page.unroute(texts)
  await page.route(texts, (route) => route.abort())
  await page.goto('/inbox')
  await expect(page.getByRole('alert')).toHaveText(
    'The workspace could not load. Save your drafts before reloading.',
  )
  await expect(page.getByRole('link', { name: 'Spaces' })).toBeVisible()
  await page.unroute(texts)
  await page.getByRole('button', { name: 'Reload page' }).click()
  await expect(heading(page)).toHaveAccessibleName('Inbox')
})

for (const failure of [
  'a missing lazy chunk preserves the tab',
  'offline import',
  'module execution error',
  'route render error',
  'global render error',
]) {
  test(failure, async ({ page, baseURL }) => {
    const logs: string[] = []
    page.on('pageerror', (e) => logs.push(e.message))
    page.on('console', (e) => logs.push(e.text()))
    await page.addInitScript(() => {
      const log = console.error
      console.error = (...args: unknown[]) => {
        log(
          JSON.stringify(args, (_key, value: unknown) =>
            value instanceof Error ? value.message : value,
          ),
        )
      }
    })
    const { entry, frame } = assetPaths()
    const frameUrl = new URL(frame, baseURL).href
    let release!: () => void
    const hold = new Promise<void>((resolve) => {
      release = resolve
    })
    const global = failure === 'global render error'
    const missingChunk = failure === 'a missing lazy chunk preserves the tab'
    let notFound = 0
    const requests = await prepare(page, global ? { hold } : {})
    if (global) {
      // Hold configuration so the failing render occurs outside the router.
      await page.route(
        entry,
        (r) =>
          r.fulfill({
            contentType: 'text/javascript',
            body:
              `document.createElement=new Proxy(document.createElement,{
          apply(target,receiver,args){
            if(args[0]==='output') throw Error('sensitive-render')
            return Reflect.apply(target,receiver,args)
          }
        });\n` + readFileSync('apps/web/dist' + entry, 'utf8'),
          }),
        { times: 1 },
      )
    } else if (missingChunk) {
      await page.route(frameUrl, async (r) => {
        await r.fulfill({
          status: 404,
          contentType: 'text/html',
          body: '<!doctype html><title>Not Found</title>',
        })
        notFound++
      })
    } else if (failure !== 'offline import') {
      await page.route(
        frame,
        (r) => {
          const body =
            failure === 'route render error'
              ? "export function Frame(){throw Error('sensitive-render')}"
              : "throw Error('sensitive-execution')"
          return r.fulfill({ body, contentType: 'text/javascript' })
        },
        { times: 1 },
      )
    }
    const render = failure.includes('render')
    const message = render
      ? 'The workspace could not open.'
      : 'The workspace could not load. Save your drafts before reloading.'
    try {
      if (global) await page.goto('/')
      else if (failure === 'offline import') await offline(page)
      else if (missingChunk)
        await Promise.all([settled(page, frameUrl), open(page)])
      else await Promise.all([open(page), response(page, frame, 200)])
      await expect(page.getByRole('alert')).toHaveText(message)
      await expect(page).toHaveTitle(message)
    } finally {
      release()
    }
    expect(requests.documents).toBe(1)
    if (!global) expect(requests.frame).toBe(1)
    if (missingChunk) expect(notFound).toBe(1)
    await expect
      .poll(() => logs.join(' '))
      .toContain(JSON.stringify([{ code: render ? 'failure' : 'loadFailure' }]))
    expect(logs.join(' ')).not.toContain('sensitive-')
    if (failure === 'route render error') {
      // A route error must leave the enclosing router operational.
      await page.evaluate(() => {
        history.pushState(null, '', '/missing')
      })
      await expect(page.getByRole('alert')).toContainText('404')
      await page.evaluate(() => {
        history.pushState(null, '', '/')
      })
      await expect(page.getByRole('alert')).toHaveText(message)
    }
    await expect(
      page.getByRole('button', { name: 'Reload page' }),
    ).toBeVisible()
  })
}

test('route exit discards pending work', async ({ page }) => {
  await prepare(page)
  const frame = assetPaths().frame
  let release!: () => void
  const hold = new Promise<void>((resolve) => {
    release = resolve
  })
  const request = page.waitForRequest(frame)
  await page.route(
    frame,
    async (r) => {
      await hold
      await r.continue()
    },
    { times: 1 },
  )
  const navigate = async (path: string) =>
    page.evaluate((next) => {
      history.pushState(null, '', next)
    }, path)
  const missing = async () => {
    await navigate('/missing')
    await expect(page.getByRole('alert')).toContainText('404')
    await expect(page).toHaveTitle('404 · Page not found.')
  }
  try {
    await open(page)
    await request
    await expect(page.getByRole('status')).toBeVisible()
    await missing()
  } finally {
    release()
  }
  const response = await (await request).response()
  expect(response?.ok()).toBe(true)
  await response?.finished()
  await expect(page).toHaveTitle('404 · Page not found.')
  await expect(page.getByRole('heading')).toHaveCount(1)
  for (let i = 0; i < 10; i++) {
    await navigate('/')
    await expect(page.getByRole('heading', { name: 'Spaces' })).toBeVisible()
    await expect(page).toHaveTitle('Spaces')
    await page.getByRole('main').getByRole('link', { name: 'Design' }).click()
    await expect(page.getByRole('heading', { name: 'Design' })).toBeVisible()
    await missing()
    await expect(page.getByRole('heading')).toHaveCount(1)
  }
})

test('production CSP', async ({ page }) => {
  await prepare(page)
  await page.addInitScript(() => {
    const violations: string[] = []
    Object.defineProperty(window, 'violations', { value: violations })
    document.addEventListener('securitypolicyviolation', (e) =>
      violations.push(e.effectiveDirective + ' ' + e.blockedURI),
    )
  })
  const response = await page.goto('/')
  const csp = await response?.headerValue('content-security-policy')
  expect(csp).toContain("default-src 'self'")
  expect(csp).toContain("script-src 'self'")
  expect(csp).not.toContain("'unsafe-eval'")
  expect(csp).not.toContain("'unsafe-inline'")
  await page.getByRole('main').getByRole('link', { name: 'Design' }).click()
  await setLook(page, { dark: true, compact: true })
  const trigger = page.getByRole('button', { name: member.name })
  await trigger.click()
  await expect(page.getByRole('menu')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(trigger).toBeFocused()
  expect(
    await page.evaluate(
      () => (window as typeof window & { violations: string[] }).violations,
    ),
  ).toEqual([])
})
