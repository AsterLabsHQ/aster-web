import { expect, it, vi } from 'vitest'
import type { Preview } from '../../domains/project-settings/src/api'
import { createPreviews } from '../../domains/project-settings/src/publish/use-publication'

const preview: Preview = {
  changes: [],
  affectedTypes: [],
  issues: [],
  hash: 'first',
}

it('shows only the answer for the latest choice of workflow', async () => {
  const previews = createPreviews()
  const show = vi.fn()
  const first = previews.show(Promise.resolve(preview), show)
  const next = { ...preview, hash: 'next', upgrade: { moving: 2, staying: 1 } }
  await previews.show(Promise.resolve(next), show)
  await first
  expect(show.mock.calls).toEqual([[next]])
})

it('ignores an answer after closing and a late refusal after reopening', async () => {
  const previews = createPreviews()
  const show = vi.fn()
  const closed = previews.show(Promise.resolve(preview), show)
  previews.forget()
  await closed
  expect(show).not.toHaveBeenCalled()

  let refuse!: () => void
  const answer = new Promise<'stale'>((resolve) => {
    refuse = () => {
      resolve('stale')
    }
  })
  const old = previews.show(answer, show)
  previews.forget()
  await previews.show(Promise.resolve(preview), show)
  refuse()
  await old
  expect(show.mock.calls).toEqual([[preview]])
})
