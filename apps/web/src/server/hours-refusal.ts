import type { HoursRefusal } from '@aster/organization/member-hours'

export function hoursRefusal(status: number, code: string): HoursRefusal {
  if (status === 400 && code === 'invalid_member_work_time') return 'invalid'
  if (status === 409 && code === 'stale_member_work_time_revision')
    return 'stale'
  if (status === 404 && code === 'tenant_member_not_found') return 'gone'
  if (status === 403) return 'forbidden'
  return 'failed'
}
