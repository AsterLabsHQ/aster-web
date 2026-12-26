import { readFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'
import { member, signedIn } from './session'

test('production shell requests only its closure', async ({
  page,
  context,
  baseURL,
}) => {
  const { initial, deferred, languages, later, added } = JSON.parse(
    readFileSync('artifacts/shell.json', 'utf8'),
  ) as {
    initial: string[]
    deferred: string[]
    languages: { en: string }
    later: { items: { en: string } }
    added: Record<string, string[]>
  }
  // Search keys and session maintenance start with the signed-in frame.
  const soon = [
    ...(added['src/search.tsx'] ?? []),
    ...(added['src/server/renewal.ts'] ?? []),
  ]
  const absolute = (file: string) => new URL(file, baseURL).href
  const runtime = absolute('runtime-config.json')
  const session = absolute('open/v1/auth/session')
  const spaces = absolute('open/v1/spaces')
  const unread = absolute('open/v1/me/notifications/unread-count')
  const early = new Set(['/', runtime, ...initial].map(absolute))
  const ready = new Set([
    ...early,
    session,
    spaces,
    unread,
    ...[languages.en, later.items.en, ...deferred, ...soon].map(absolute),
  ])
  const requests = new Map<string, number>()
  const pendingEarly = new Set(early)
  let earlyDone: () => void = () => {
    throw Error('EARLY_HOLD')
  }
  const allEarly = new Promise<void>((resolve) => {
    earlyDone = resolve
  })
  const resource = (url: string) =>
    url === absolute('/')
      ? 'document'
      : [runtime, session, spaces, unread].includes(url)
        ? 'fetch'
        : url.endsWith('.css')
          ? 'stylesheet'
          : url.endsWith('.woff2')
            ? 'font'
            : 'script'
  const violations: string[] = []
  let configured = false
  function observe(url: string, method: string, kind: string) {
    const count = (requests.get(url) ?? 0) + 1
    requests.set(url, count)
    if (pendingEarly.delete(url) && pendingEarly.size === 0) earlyDone()
    if (!ready.has(url)) violations.push('LAZY_REQUEST ' + url)
    else if (!configured && !early.has(url))
      violations.push('LAZY_BEFORE_CONFIG ' + url)
    else if (method !== 'GET' || kind !== resource(url))
      violations.push('LAZY_RESOURCE ' + method + ' ' + kind + ' ' + url)
    else if (count !== 1)
      violations.push('LAZY_REPEAT ' + url + ' #' + String(count))
  }
  context.on('request', (request) => {
    observe(request.url(), request.method(), request.resourceType())
  })
  page.on('response', (response) => {
    if (response.url() === runtime && response.ok()) configured = true
  })
  page.on('worker', (worker) => violations.push('LAZY_WORKER ' + worker.url()))
  context.on('serviceworker', (worker) =>
    violations.push('LAZY_WORKER ' + worker.url()),
  )
  const profiler = await context.newCDPSession(page)
  await profiler.send('Performance.enable')
  let releaseConfig: () => void = () => {
    throw Error('CONFIG_HOLD')
  }
  const config = new Promise<void>((resolve) => {
    releaseConfig = resolve
  })
  await page.route('**/runtime-config.json', async (r) => {
    await config
    await r.fulfill({ json: { locale: 'en', deployment: 'cloud' } })
  })
  await signedIn(page)
  try {
    // Release the config route before loadConfig's 5 s abort timer can fire.
    await page.goto('/', { waitUntil: 'commit' })
    await Promise.all([
      allEarly,
      expect(page.getByRole('status')).toBeVisible(),
    ])
    expect([...requests.keys()].sort()).toEqual([...early].sort())
    expect(violations).toEqual([])
  } finally {
    releaseConfig()
  }
  await expect(page.getByRole('heading', { name: 'Spaces' })).toBeVisible()
  await expect(page.getByRole('main').getByRole('link')).toHaveCount(3)
  const trigger = page.getByRole('button', { name: member.name })
  await trigger.click()
  await expect(page.getByRole('menu')).toBeVisible()
  const interactiveMs = await page.evaluate(() => performance.now())
  const { metrics } = await profiler.send('Performance.getMetrics')
  const timing = Object.fromEntries(
    metrics
      .filter((m) => ['ScriptDuration', 'V8CompileDuration'].includes(m.name))
      .map((m) => [m.name, m.value]),
  )
  console.log('Shell timings', { interactiveMs, ...timing })
  await profiler.detach()
  await page.keyboard.press('Escape')
  await expect(trigger).toBeFocused()
  expect(configured).toBe(true)
  await expect.poll(() => requests.size).toBe(ready.size)
  expect([...requests.keys()].sort()).toEqual([...ready].sort())
  expect(violations).toEqual([])

  await page.evaluate(async (url) => {
    await fetch(url)
  }, runtime)
  expect(violations.splice(0)).toEqual(['LAZY_REPEAT ' + runtime + ' #2'])
  for (const [method, kind] of [
    ['POST', 'fetch'],
    ['GET', 'script'],
  ] as const) {
    observe(runtime, method, kind)
    expect(violations.splice(0)).toEqual([
      'LAZY_RESOURCE ' + method + ' ' + kind + ' ' + runtime,
    ])
  }
  const denied = await page.evaluate(
    () =>
      new Promise<string>((resolve) => {
        const url = URL.createObjectURL(
          new Blob(['self.close()'], { type: 'text/javascript' }),
        )
        function onViolation(event: SecurityPolicyViolationEvent) {
          if (event.effectiveDirective !== 'worker-src') return
          document.removeEventListener('securitypolicyviolation', onViolation)
          URL.revokeObjectURL(url)
          resolve(event.blockedURI)
        }
        document.addEventListener('securitypolicyviolation', onViolation)
        new Worker(url)
      }),
  )
  expect(denied).toMatch(/^blob/)

  for (const kind of ['prefetch', 'modulepreload', 'worker', 'renamed']) {
    const url = absolute('assets/' + kind + '-fixture.js')
    if (kind === 'renamed') {
      configured = false
      ready.add(url)
    }
    await page.route(url, (r) =>
      r.fulfill({
        contentType: 'text/javascript',
        body:
          kind === 'worker'
            ? 'self.onmessage = () => self.close()'
            : 'export {}',
      }),
    )
    const seen = context.waitForEvent('request', (req) => req.url() === url)
    if (kind === 'worker') {
      const spawned = page.waitForEvent('worker', (w) => w.url() === url)
      const handle = await page.evaluateHandle(
        (target) => new Worker(target),
        url,
      )
      try {
        const [, worker] = await Promise.all([seen, spawned])
        const closed = worker.waitForEvent('close')
        await handle.evaluate((w) => {
          w.postMessage('close')
        })
        await closed
      } finally {
        await handle.dispose()
      }
    } else {
      await page.evaluate(
        ({ kind, url }) => {
          const link = document.createElement('link')
          link.rel = kind === 'renamed' ? 'prefetch' : kind
          link.href = url
          document.head.append(link)
        },
        { kind, url },
      )
      await seen
    }
    const expected = [
      (kind === 'renamed' ? 'LAZY_BEFORE_CONFIG ' : 'LAZY_REQUEST ') + url,
    ]
    if (kind === 'worker') expected.push('LAZY_WORKER ' + url)
    expect(violations.splice(0).sort()).toEqual(expected.sort())
  }
})
