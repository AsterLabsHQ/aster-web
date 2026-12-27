import { expect, it } from 'vitest'
import { editApprovers } from '../../domains/spaces/src/data/settings'

it('saves the full list against the revision where editing began, even when clearing it', () => {
  const original = { revision: 0, approverMemberIds: [] }
  const revised = { revision: 8, approverMemberIds: ['maya', 'noor'] }
  const draft = editApprovers(original, undefined, ['maya'])
  expect(draft).toEqual({ revision: 0, approverMemberIds: ['maya'] })
  expect(editApprovers(revised, draft, [])).toEqual(original)
  expect(editApprovers(revised, draft, ['noor', 'maya'])).toBeUndefined()
  expect(editApprovers(revised, undefined, ['noor'])).toEqual({
    revision: 8,
    approverMemberIds: ['noor'],
  })
})
