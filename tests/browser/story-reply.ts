import type { Page } from '@playwright/test'

type HeldReply = {
  id: number
  run: () => void
}
type ReplyHost = Window & {
  __heldReplies?: HeldReply[]
}

export async function holdReply(page: Page) {
  // Hold only the story's reply so a second press cannot race the server.
  await page.addInitScript(() => {
    const host = window as ReplyHost
    const queue: HeldReply[] = []
    host.__heldReplies = queue
    let nextId = -1
    window.setTimeout = new Proxy(window.setTimeout, {
      apply: (start, scope, args: unknown[]): unknown => {
        const [run, delay, ...rest] = args
        if (delay !== 400 || typeof run !== 'function')
          return Reflect.apply(start, scope, args)
        const id = nextId--
        queue.push({
          id,
          run: () => {
            Reflect.apply(run, scope, rest)
          },
        })
        return id
      },
    })
    window.clearTimeout = new Proxy(window.clearTimeout, {
      apply: (stop, scope, args: unknown[]): unknown => {
        const [id] = args
        if (typeof id === 'number' && id < 0) {
          const index = queue.findIndex((entry) => entry.id === id)
          if (index !== -1) queue.splice(index, 1)
          return undefined
        }
        return Reflect.apply(stop, scope, args)
      },
    })
  })
}

export async function reply(page: Page) {
  await page.waitForFunction(
    () => ((window as ReplyHost).__heldReplies?.length ?? 0) > 0,
  )
  await page.evaluate(() => {
    const next = (window as ReplyHost).__heldReplies?.shift()
    next?.run()
  })
}
