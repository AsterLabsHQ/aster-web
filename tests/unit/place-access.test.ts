import { expect, it, vi } from 'vitest'
import {
  afterDetail,
  checkReason,
  confirmDecision,
} from '../../domains/spaces/src/access/model'
import {
  readStatus,
  type AccessApi,
  type AccessRequest,
} from '../../domains/spaces/src/data/access'
import { sendKey } from '../../packages/platform/src/send-key'

const signal = new AbortController().signal
const available = { name: 'Studio', member: false, canRequest: true }
const waiting = { ...available, pendingRequestId: 'ask' }
const pending: AccessRequest = {
  id: 'ask',
  applicantMemberId: 'id',
  applicantName: 'Maya',
  reason: 'Read the brief',
  status: 'pending',
  createdAt: '2026-12-20T03:00:00Z',
}
function reads() {
  return {
    availability: vi.fn<AccessApi['availability']>(),
    latest: vi.fn<AccessApi['latest']>(),
    detail: vi.fn<AccessApi['detail']>(),
  }
}

it('never asks for history or returns a name when a place is hidden', async () => {
  const api = reads()
  api.availability
    .mockResolvedValueOnce('hidden')
    .mockResolvedValueOnce({ ...available, member: true })
  expect(await readStatus(api, signal)).toBe('hidden')
  expect(await readStatus(api, signal)).toBe('member')
  expect(api.latest).not.toHaveBeenCalled()
  expect(api.detail).not.toHaveBeenCalled()
})

it('uses the pending id even if the space accepts replacement requests', async () => {
  const api = reads()
  api.availability.mockResolvedValue(waiting)
  api.detail.mockResolvedValueOnce(pending).mockResolvedValueOnce('hidden')
  expect(await readStatus(api, signal)).toEqual({
    name: available.name,
    canRequest: true,
    request: pending,
  })
  expect(api.detail).toHaveBeenCalledWith(pending.id, signal)
  expect(api.latest).not.toHaveBeenCalled()
  expect(await readStatus(api, signal)).toBe('hidden')
})

it('checks membership again when an approval overtakes the pending detail', async () => {
  const api = reads()
  api.availability
    .mockResolvedValueOnce(waiting)
    .mockResolvedValueOnce({ ...available, member: true, canRequest: false })
  api.detail.mockResolvedValueOnce({ ...pending, status: 'approved' })
  expect(await readStatus(api, signal)).toBe('member')
  expect(api.availability).toHaveBeenCalledTimes(2)
})

it('keeps the newest rejection independent of whether another attempt is allowed', async () => {
  const api = reads()
  const rejected = { ...pending, status: 'rejected' } as const
  api.latest.mockResolvedValue(rejected)
  for (const canRequest of [true, false]) {
    api.availability.mockResolvedValueOnce({ ...available, canRequest })
    expect(await readStatus(api, signal)).toEqual({
      name: available.name,
      canRequest,
      request: rejected,
    })
  }
})

it('validates trimmed reasons in Unicode code points and only requires one for a space', () => {
  expect(checkReason('project', '  ')).toBeUndefined()
  expect(checkReason('space', '  ')).toBe('required')
  expect(checkReason('space', '\u0000')).toBe('invalid')
  expect(checkReason('space', ' ' + '🌱'.repeat(500) + ' ')).toBeUndefined()
  expect(checkReason('project', '🌱'.repeat(501))).toBe('long')
})

it('retries the same application with its original key and never reuses it for a different role or reason', () => {
  const newKey = vi
    .fn<() => string>()
    .mockReturnValueOnce('first')
    .mockReturnValueOnce('role')
    .mockReturnValueOnce('reason')
  const input = { role: 'viewer', reason: 'Read the brief' }
  const sent = sendKey(undefined, input, newKey)
  expect(sendKey(sent, { ...input }, newKey).key).toBe('first')
  expect(sendKey(sent, { ...input, role: 'editor' }, newKey).key).toBe('role')
  expect(sendKey(sent, { ...input, reason: 'Check dates' }, newKey).key).toBe(
    'reason',
  )
})

it('asks before rejecting or granting membership that the reviewer cannot correct', () => {
  const approve = { decision: 'approve', role: 'editor' } as const
  expect(confirmDecision(true, approve)).toBe(false)
  expect(confirmDecision(false, approve)).toBe(true)
  expect(confirmDecision(true, { decision: 'reject' })).toBe(true)
  expect(confirmDecision(false, { decision: 'reject' })).toBe(true)
})

it('replaces a changed pending request and removes only the one that was decided', () => {
  const other = { ...pending, id: 'other' }
  const rows = [pending, other]
  const changed = { ...pending, reason: 'Check dates' }
  expect(afterDetail(rows, changed)).toEqual([changed, other])
  expect(afterDetail(rows, { ...pending, status: 'approved' })).toEqual([other])
  expect(afterDetail(rows, { ...pending, status: 'rejected' })).toEqual([other])
  expect(rows).toEqual([pending, other])
})
