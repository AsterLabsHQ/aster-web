import { expect, it, vi } from 'vitest'
import type { BatchJob } from '../../domains/work-items/src/bulk/api'
import {
  followBatch,
  outcome,
  refusedIds,
  running,
} from '../../domains/work-items/src/bulk/jobs/model'

const job: BatchJob = {
  id: 'batch',
  action: 'archive',
  status: 'running',
  createdAt: '2026-02-13T12:00:00Z',
  expiresAt: '2026-02-14T12:00:00Z',
  totalItems: 120,
  changedItems: 48,
  rejectedItems: 2,
}
const refused = [
  { id: 'later', code: 'stale_revision' },
  { id: 'owner', code: 'record_archive_blocked' },
] as const

it('keeps successes, refusals and untried items distinct when a batch stops', () => {
  expect(running({ ...job, status: 'queued' })).toBe(true)
  expect(running(job)).toBe(true)
  expect(refusedIds(job, refused)).toBeUndefined()
  for (const status of ['canceled', 'failed'] as const) {
    const stopped = { ...job, status }
    expect(running(stopped)).toBe(false)
    expect(outcome(stopped)).toStrictEqual({ done: 50, untried: 70 })
    expect(refusedIds(stopped, refused)).toStrictEqual(['later', 'owner'])
  }
})

it('offers a new selection only for a complete, distinct list of refusals', () => {
  const finished = { ...job, changedItems: 118, status: 'completed' } as const
  expect(outcome(finished)).toStrictEqual({ done: 120, untried: 0 })
  expect(refusedIds(finished, refused)).toStrictEqual(['later', 'owner'])
  expect(refusedIds(finished, refused.slice(0, 1))).toBeUndefined()
  expect(refusedIds(finished, [refused[0], refused[0]])).toBeUndefined()
  expect(
    refusedIds({ ...finished, rejectedItems: 0, changedItems: 120 }, []),
  ).toBeUndefined()
})

function listener(get: () => BatchJob | string | undefined) {
  return {
    read: vi.fn(() => Promise.resolve(get())),
    report: vi.fn<(value: BatchJob | string) => void>(),
    finish: vi.fn<() => void>(),
  }
}

it('shares one read when a route rediscovers a job and reports to the newest page', async () => {
  const ask = followBatch()
  const first = listener(() => job)
  const last = listener(() => ({
    ...job,
    changedItems: 118,
    status: 'completed',
  }))
  const active = new Set([first, last])
  const { signal } = new AbortController()
  expect(await ask(active, signal)).toBe('later')
  expect(first.read).toHaveBeenCalledTimes(1)
  expect(last.read).not.toHaveBeenCalled()
  expect(first.report).not.toHaveBeenCalled()
  expect(last.report).toHaveBeenCalledWith(job)
  expect(first.finish).toHaveBeenCalledTimes(1)
  active.delete(first)
  expect(await ask(active, signal)).toBe('stop')
  expect(last.report).toHaveBeenLastCalledWith({
    ...job,
    changedItems: 118,
    status: 'completed',
  })
  expect(last.finish).toHaveBeenCalledTimes(1)
})

it('retries lost connections without repeating notices or treating acceptance as success', async () => {
  const ask = followBatch()
  const results = [job, job, 'failed', 'failed', job, 'record_batch_not_found']
  const page = listener(() => results.shift())
  const active = new Set([page])
  const { signal } = new AbortController()
  for (const step of ['later', 'later', 'failed', 'failed', 'later']) {
    expect(await ask(active, signal)).toBe(step)
    expect(page.finish).not.toHaveBeenCalled()
  }
  expect(page.report.mock.calls).toStrictEqual([[job], ['failed'], [job]])
  expect(await ask(active, signal)).toBe('stop')
  expect(page.report).toHaveBeenLastCalledWith('record_batch_not_found')
  expect(page.finish).toHaveBeenCalledOnce()
})

it('drops an outcome delivered after the session ended', async () => {
  const ask = followBatch()
  const owner = new AbortController()
  const page = listener(() => {
    owner.abort()
    return { ...job, status: 'canceled' }
  })
  expect(await ask(new Set([page]), owner.signal)).toBe('stop')
  expect(page.report).not.toHaveBeenCalled()
  expect(page.finish).not.toHaveBeenCalled()
})
