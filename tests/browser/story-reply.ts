import type { Page } from '@playwright/test'

export async function holdReply(page: Page) {
  // Hold only the story's reply so a second press cannot race the server.
  await page.addInitScript(() => {
    window.setTimeout = new Proxy(window.setTimeout, {
      apply: (start, scope, args: unknown[]): unknown => {
        const [run, delay] = args
        if (delay !== 400 || typeof run !== 'function')
          return Reflect.apply(start, scope, args)
        window.addEventListener(
          'reply',
          () => {
            Reflect.apply(run, scope, [])
          },
          {
            once: true,
          },
        )
        return 0
      },
    })
  })
}

export async function reply(page: Page) {
  await page.evaluate(() => window.dispatchEvent(new Event('reply')))
}
