import { HttpError } from '@aster/transport'
import { expect, it } from 'vitest'
import { memberRefusal } from '../../apps/web/src/server/members'

it('offers a handover only for the assignment conflict on removal', () => {
  const conflict = (code: string) =>
    memberRefusal(new HttpError(409, code, null))
  expect(conflict('member_has_assignments')).toBe('assigned')
  expect(conflict('last_project_admin')).toBe('lastAdmin')
  expect(conflict('last_space_admin')).toBe('lastAdmin')
  expect(conflict('unknown')).toBe('failed')
  const refused = (status: number) =>
    memberRefusal(new HttpError(status, 'member_has_assignments', null))
  expect(refused(403)).toBe('forbidden')
  expect(refused(404)).toBe('gone')
  expect(refused(500)).toBe('failed')
  expect(memberRefusal(new TypeError())).toBe('failed')
})
