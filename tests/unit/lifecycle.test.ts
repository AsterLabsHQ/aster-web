import { expect, it, vi } from 'vitest'
import { ResourceOwner } from '@aster/platform'

it('releases owners in reverse order and ignores work resolved after disposal', async () => {
  let count = 0
  for (let i = 0; i < 10; i++) {
    const owner = new ResourceOwner()
    const actions: string[] = []
    count++
    owner.own(() => {
      count--
      actions.push('connection')
    })
    owner.own(() => {
      actions.push('subscription')
    })
    const commit = vi.fn()
    await owner.run(() => Promise.resolve(1), commit)
    let resolveTask!: (value: number) => void
    const deferred = new Promise<number>((resolve) => {
      resolveTask = resolve
    })
    const abort = vi.fn()
    const removed = vi.fn()
    const pending = owner.run((signal) => {
      signal.addEventListener('abort', abort, { once: true })
      signal.addEventListener('abort', removed)
      signal.removeEventListener('abort', removed)
      return deferred
    }, commit)
    owner.dispose()
    owner.dispose()
    resolveTask(2)
    owner.own(() => {
      actions.push('late')
    })
    await pending
    expect(commit.mock.calls).toEqual([[1]])
    expect(owner.signal.aborted).toBe(true)
    expect(abort).toHaveBeenCalledOnce()
    expect(removed).not.toHaveBeenCalled()
    expect(count).toBe(0)
    expect(actions).toEqual(['subscription', 'connection', 'late'])
  }
})

it('propagates active errors and completes cleanup even when one resource fails', async () => {
  const owner = new ResourceOwner()
  const cleanup = vi.fn()
  owner.own(cleanup)
  owner.own(() => {
    throw new Error('cleanup')
  })
  await expect(
    owner.run(() => Promise.reject(new Error('job')), vi.fn()),
  ).rejects.toThrow('job')
  expect(() => {
    owner.dispose()
  }).toThrow('RESOURCE_DISPOSE')
  expect(cleanup).toHaveBeenCalledOnce()
})
