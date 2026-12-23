import { expect, it, vi } from 'vitest'
import { keptPages } from '../../packages/platform/src/pages'
import { queryScope } from '@aster/platform'

type Page = { readonly items: readonly string[] }
const person = { tenantId: 'north', memberId: 'maya', name: 'Maya' }

function open() {
  const { client, key, retire } = queryScope(person, 1)
  const queryKey = key('detail', 'comments')
  const answers: ((page: Page) => void)[] = []
  client.setQueryData(queryKey, { pages: [{ items: ['old'] }], pageParams: [] })
  // A reading that started before the change and answers later.
  function read() {
    return client.query({
      queryKey,
      queryFn: () =>
        new Promise((resolve) => {
          answers.push((page) => {
            resolve({ pages: [page], pageParams: [] })
          })
        }),
    })
  }
  return { kept: keptPages<Page>(client, queryKey), answers, read, retire }
}
const correct = (page: Page) => ({
  items: page.items.map((item) => (item === 'old' ? 'new' : item)),
})

it('keeps a change that an older answer would take away', async () => {
  const { kept, answers, read } = open()
  const reading = read()
  kept.change(correct)
  expect(kept.get()).toEqual([{ items: ['new'] }])
  answers[0]?.({ items: ['later', 'old'] })
  await reading
  await vi.waitFor(() => {
    expect(kept.get()).toEqual([{ items: ['later', 'new'] }])
  })
})

it('changes nothing after the session has ended', async () => {
  const { kept, answers, read, retire } = open()
  const reading = read().catch(() => 'ended')
  kept.change(correct)
  retire()()
  answers[0]?.({ items: ['old'] })
  await reading
  await kept.settled()
  expect(kept.get()).toEqual([])
  expect(kept.shown()).toBe(false)
})
