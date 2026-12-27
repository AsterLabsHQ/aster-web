import * as z from 'zod/mini'
import { createTransport, type Cancellation, type Token } from './index'
import {
  id,
  moment,
  read,
  send,
  type Body,
  type Registry,
  type Schemas,
} from './operations'
import {
  dailyMinutes,
  remainingMinutes,
  revision,
  withinYear,
} from './working-days'

const fields = {
  startDate: z.iso.date(),
  endDate: z.iso.date(),
  minutes: remainingMinutes,
}
function settings(period: z.ZodMiniType<Schemas['MemberWorkTimeAbsence']>) {
  return {
    dailyMinutes: z.exactOptional(dailyMinutes),
    absences: z.array(period.check(z.refine(withinYear))).check(
      z.maxLength(200),
      z.refine((rows) =>
        rows.every((row, index) => {
          const next = rows.at(index + 1)
          return !next || row.endDate < next.startDate
        }),
      ),
    ),
  }
}
const answer = z.object({
  memberId: id,
  revision,
  updatedAt: z.exactOptional(moment),
  ...settings(z.object(fields)),
}) satisfies z.ZodMiniType<Schemas['MemberWorkTime']>
const input = z.strictObject({
  expectedRevision: revision,
  ...settings(z.strictObject(fields)),
}) satisfies z.ZodMiniType<Body<'replaceMemberWorkTime'>>
type Replacement = Omit<Body<'replaceMemberWorkTime'>, 'absences'> & {
  absences: readonly Schemas['MemberWorkTimeAbsence'][]
}
const path = '/open/v1/tenant/members/{memberId}/work-time'
const registry: Registry = [
  ['getMemberWorkTime', read(path)],
  [
    'replaceMemberWorkTime',
    {
      ...send('PUT', path, input),
      conflicts: { stale_member_work_time_revision: 'diff' },
    },
  ],
]
function forMember(memberId: string, value: unknown) {
  const time = answer.parse(value)
  if (time.memberId !== memberId) throw new Error('MEMBER_WORK_TIME')
  return time
}
export function connectMemberHours(token: Token) {
  const request = createTransport(registry, token)
  return {
    async getMemberWorkTime(memberId: string, signal: Cancellation) {
      const { value } = await request('getMemberWorkTime', {
        params: { memberId },
        signal,
      })
      return forMember(memberId, value)
    },
    async replaceMemberWorkTime(memberId: string, body: Replacement) {
      const { value } = await request('replaceMemberWorkTime', {
        params: { memberId },
        body,
      })
      return forMember(memberId, value)
    },
  }
}
