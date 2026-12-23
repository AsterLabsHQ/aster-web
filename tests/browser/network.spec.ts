import { readFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'

test('production shell requests only its closure', async ({
  page,
  context,
  baseURL,
}) => {
  const { initial, deferred } = JSON.parse(
    readFileSync('artifacts/shell.json', 'utf8'),
  ) as {
    initial: string[]
    deferred: string[]
  }
  const absolute = (file: string) => new URL(file, baseURL).href
  const runtime = absolute('runtime-config.json')
  const session = absolute('open/v1/auth/session')
  const early = new Set(['/', runtime, ...initial].map(absolute))
  const ready = new Set([...early, session, ...deferred.map(absolute)])
  const requests = new Map<string, number>()
  const resource = (url: string) =>
    url === absolute('/')
      ? 'document'
      : url === runtime || url === session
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
  await page.route(session, (r) =>
    r.fulfill({
      json: {
        tenantId: 'north',
        memberId: 'maya',
        name: 'Maya Patel',
        tenantAdmin: false,
        expiresAt: '2027-01-01T00:00:00Z',
        csrfToken: 'token',
      },
    }),
  )
  try {
    await page.goto('/')
    await expect(page.getByRole('status')).toBeVisible()
    await expect.poll(() => requests.has(runtime)).toBe(true)
    await page.evaluate(() => document.fonts.ready)
    expect([...requests.keys()].sort()).toEqual([...early].sort())
    expect(violations).toEqual([])
  } finally {
    releaseConfig()
  }
  await expect(page.getByRole('heading', { name: 'Aster' })).toBeVisible()
  const trigger = page.getByRole('button', { name: 'About Aster' })
  await trigger.click()
  await expect(page.getByRole('dialog')).toBeVisible()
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
        body: kind === 'worker' ? 'self.close()' : 'export {}',
      }),
    )
    const seen = context.waitForEvent('request', (req) => req.url() === url)
    const closed =
      kind === 'worker'
        ? page
            .waitForEvent('worker', (w) => w.url() === url)
            .then((w) => w.waitForEvent('close'))
        : null
    await page.evaluate(
      ({ kind, url }) => {
        if (kind === 'worker') {
          new Worker(url)
          return
        }
        const link = document.createElement('link')
        link.rel = kind === 'renamed' ? 'prefetch' : kind
        link.href = url
        document.head.append(link)
      },
      { kind, url },
    )
    await seen
    if (closed) await closed
    const expected = [
      (kind === 'renamed' ? 'LAZY_BEFORE_CONFIG ' : 'LAZY_REQUEST ') + url,
    ]
    if (kind === 'worker') expected.push('LAZY_WORKER ' + url)
    expect(violations.splice(0).sort()).toEqual(expected.sort())
  }
})
