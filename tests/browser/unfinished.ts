import { test } from '@playwright/test'

// A page that waits forever looks the same whatever it waits for. A failure
// therefore names the requests without an answer, and what went wrong.
export function reportUnfinished() {
  const waiting = new Map<object, string>()
  const problems: string[] = []
  test.beforeEach(({ page }) => {
    waiting.clear()
    problems.length = 0
    page.on('request', (request) => {
      waiting.set(request, request.method() + ' ' + request.url())
    })
    page.on('requestfinished', (request) => {
      waiting.delete(request)
    })
    page.on('requestfailed', (request) => {
      waiting.delete(request)
      problems.push(request.url() + ' ' + (request.failure()?.errorText ?? ''))
    })
    page.on('pageerror', ({ message }) => {
      problems.push(message)
    })
  })
  test.afterEach(async ({ page }, info) => {
    if (info.status === info.expectedStatus) return
    await info.attach('unfinished requests', {
      contentType: 'text/plain',
      body: [page.url(), ...waiting.values(), 'Problems:', ...problems].join(
        '\n',
      ),
    })
  })
}
