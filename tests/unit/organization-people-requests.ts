import { expect, it, vi } from 'vitest'
import { HttpError, type Cancellation, type Token } from '@aster/transport'
import { connectInvitations } from '@aster/transport/invitations'
import { connectMemberHours } from '@aster/transport/member-hours'
import { connectWorkCalendar } from '@aster/transport/work-calendar'

const token = () => 'csrf'
const signal = new AbortController().signal
const updatedAt = '2026-05-01T10:30:00Z'
const workweek = { revision: 0, workingWeekdays: [1, 2, 3, 4, 5] }
const defaults = { ...workweek, standardDailyMinutes: 480, canEdit: true }
const date = '2026-05-01'
const working = false
const draft = {
  ...workweek,
  holidayRegion: 'CN',
  rules: [{ date, working, repeatEveryDays: 7, untilDate: '2026-06-30' }],
  dailyWorkTimeLimitMinutes: 0,
}
const range = { startDate: date, endDate: date, calendar: draft }
const published = {
  ...defaults,
  revision: 1,
  holidayRegion: 'CN',
  rules: draft.rules,
}
const dataset = { region: 'CN', year: 2026, updatedAt, revision: 1 }
const summary = { ...dataset, dayCount: 1 }
const holidays = { ...dataset, days: [{ date, working, name: 'Labor Day' }] }
const preview = {
  revision: 0,
  holidayRegion: 'CN',
  holidayDataMissing: false,
  days: [{ date, working, source: 'rule' }],
}
const absence = { startDate: date, endDate: '2026-05-02', minutes: 90 }
const hours = {
  memberId: 'maya',
  absences: [absence],
  dailyMinutes: 450,
  revision: 1,
  updatedAt,
}
const replacement = {
  expectedRevision: 0,
  dailyMinutes: 450,
  absences: [absence],
}
const create = {
  targets: ['one@example.test', 'two@example.test'],
  roleGrants: [
    { spaceId: 'design', role: 'member' },
    { projectId: 'apollo', role: 'viewer' },
  ],
} as const
export const invitationId = '01981f3e-7b52-7d3a-9c41-3f2b6a1d5e93'
const pending = {
  id: invitationId,
  target: create.targets[0],
  roleGrants: create.roleGrants,
  invitedBy: { id: 'maya', name: 'Maya' },
  status: 'pending',
  createdAt: updatedAt,
  expiresAt: '2026-05-08T10:30:00Z',
}
const other = {
  ...pending,
  id: '01981f3e-7b52-7d3a-9c41-3f2b6a1d5e94',
  target: create.targets[1],
}
const results = { items: [pending, other] }
const resent = { ...pending, expiresAt: '2026-05-09T10:30:00Z' }
export const peopleAnswers: readonly (readonly [string, unknown])[] = [
  ['getTenantWorkCalendar', defaults],
  ['updateTenantWorkCalendar', published],
  ['previewTenantWorkCalendar', { ...preview, extra: true }],
  ['listHolidayCalendars', { calendars: [summary] }],
  ['getHolidayCalendar', holidays],
  [
    'getMemberWorkTime',
    { ...hours, extra: true, absences: [{ ...absence, extra: true }] },
  ],
  ['replaceMemberWorkTime', hours],
  [
    'listTenantInvitations',
    { items: [{ ...pending, extra: true }], nextCursor: 'more' },
  ],
  ['createTenantInvitations', results],
  ['resendTenantInvitation', resent],
  ['revokeTenantInvitation', undefined],
]
const bodies = new Map<string, unknown>([
  ['updateTenantWorkCalendar', draft],
  ['previewTenantWorkCalendar', range],
  ['replaceMemberWorkTime', replacement],
  ['createTenantInvitations', create],
  ['resendTenantInvitation', undefined],
  ['revokeTenantInvitation', undefined],
])
export function peopleRequest(
  id: string,
  body: Record<string, unknown> | undefined,
) {
  if (id === 'listTenantInvitations')
    return [
      ['limit', '50'],
      ['cursor', 'a+b'],
    ]
  if (!bodies.has(id)) return undefined
  expect(body, id).toStrictEqual(bodies.get(id))
  return []
}
export async function callPeopleSettings(session: Token, cancel: Cancellation) {
  const calendar = connectWorkCalendar(session)
  expect(await calendar.getTenantWorkCalendar(cancel)).toStrictEqual(defaults)
  expect(await calendar.listHolidayCalendars(cancel)).toStrictEqual([summary])
  expect(await calendar.getHolidayCalendar('CN', 2026, cancel)).toStrictEqual(
    holidays,
  )
  expect(await calendar.previewTenantWorkCalendar(range, cancel)).toStrictEqual(
    preview,
  )
  expect(await calendar.updateTenantWorkCalendar(draft)).toStrictEqual(
    published,
  )
  const member = connectMemberHours(session)
  expect(await member.getMemberWorkTime('maya', cancel)).toStrictEqual(hours)
  expect(await member.replaceMemberWorkTime('maya', replacement)).toStrictEqual(
    hours,
  )
  const invitations = connectInvitations(session)
  expect(await invitations.listTenantInvitations('a+b', cancel)).toStrictEqual({
    items: [pending],
    nextCursor: 'more',
  })
  expect(await invitations.createTenantInvitations(create)).toStrictEqual(
    results.items,
  )
  expect(await invitations.resendTenantInvitation(invitationId)).toStrictEqual(
    resent,
  )
  await invitations.revokeTenantInvitation(invitationId)
}

function respond(value: unknown, status = 200) {
  vi.stubGlobal('fetch', () =>
    Promise.resolve(Response.json(value, { status })),
  )
}
it('rejects incorrect revisions, dates, unknown settings and incomplete calendar answers', async () => {
  const api = connectWorkCalendar(token)
  for (const bad of [
    { ...defaults, extra: true },
    { ...defaults, workingWeekdays: [1, 1] },
    { ...defaults, dailyWorkTimeLimitMinutes: 0 },
    { ...defaults, canEdit: 0 },
    workweek,
    { ...defaults, rules: [{ date, working, untilDate: date }] },
  ]) {
    respond(bad)
    await expect(api.getTenantWorkCalendar(signal)).rejects.toThrow()
  }
  for (const bad of [
    { ...preview, days: [] },
    { ...preview, missingHolidayYears: [2101] },
    { ...preview, days: [{ date, working, source: 'other' }] },
  ]) {
    respond(bad)
    await expect(api.previewTenantWorkCalendar(range, signal)).rejects.toThrow()
  }
  respond({ ...holidays, region: 'US' })
  await expect(api.getHolidayCalendar('CN', 2026, signal)).rejects.toThrow()
  respond({ calendars: [{ ...summary, dayCount: 367 }] })
  await expect(api.listHolidayCalendars(signal)).rejects.toThrow()
  respond({ code: 'stale_work_calendar_revision', message: 'changed' }, 409)
  await expect(api.updateTenantWorkCalendar(draft)).rejects.toMatchObject({
    recovery: 'diff',
  })
})
it('keeps replacement bodies closed and validates the exact member and period order', async () => {
  const member = connectMemberHours(token)
  const request = vi.fn()
  vi.stubGlobal('fetch', request)
  const extra = { ...replacement, absences: [{ ...absence, other: true }] }
  await expect(member.replaceMemberWorkTime('maya', extra)).rejects.toThrow(
    'TRANSPORT_BODY',
  )
  await expect(
    member.replaceMemberWorkTime('maya', {
      ...replacement,
      expectedRevision: -1,
    }),
  ).rejects.toThrow('TRANSPORT_BODY')
  await expect(
    connectWorkCalendar(token).updateTenantWorkCalendar(defaults),
  ).rejects.toThrow('TRANSPORT_BODY')
  expect(request).not.toHaveBeenCalled()
  for (const bad of [
    { ...hours, memberId: 'other' },
    { ...hours, absences: [absence, absence] },
    { ...hours, absences: [{ ...absence, minutes: 1441 }] },
    { ...hours, dailyMinutes: 0 },
  ]) {
    respond(bad)
    await expect(member.getMemberWorkTime('maya', signal)).rejects.toThrow()
  }
  respond({ code: 'stale_member_work_time_revision', message: 'changed' }, 409)
  await expect(
    member.replaceMemberWorkTime('maya', replacement),
  ).rejects.toMatchObject({ recovery: 'diff' })
})
it('keeps invitation refusals private and binds the target to this batch', async () => {
  const api = connectInvitations(token)
  for (const code of ['already_tenant_member', 'invitation_pending']) {
    respond(
      { code, message: other.target, details: { target: other.target } },
      409,
    )
    await expect(api.createTenantInvitations(create)).resolves.toEqual({
      code,
      refusedIndex: 1,
    })
    for (const target of ['foreign@example.test', 1]) {
      respond({ code, message: other.target, details: { target } }, 409)
      await expect(api.createTenantInvitations(create)).rejects.toThrow(
        /^INVITATION_/,
      )
    }
  }
  respond(
    {
      code: 'invitation_rate_limited',
      message: other.target,
      details: { target: other.target },
    },
    429,
  )
  const error: unknown = await api
    .createTenantInvitations(create)
    .catch((failure: unknown) => failure)
  expect(error).toBeInstanceOf(HttpError)
  expect(String(error) + JSON.stringify(error)).not.toContain(other.target)
})
it('rejects incomplete invitation results, unknown states, and grants outside their scope', async () => {
  const api = connectInvitations(token)
  for (const invalid of [
    { ...pending, status: 'open' },
    { ...pending, roleGrants: [{ role: 'viewer', spaceId: 'design' }] },
    {
      ...pending,
      roleGrants: [{ role: 'admin', spaceId: 'design', projectId: 'apollo' }],
    },
    { ...pending, invitedBy: { id: 'maya' } },
  ]) {
    respond({ items: [invalid] })
    await expect(api.listTenantInvitations(undefined, signal)).rejects.toThrow(
      'INVITATION_RESPONSE',
    )
  }
  respond({ items: [pending] }, 201)
  await expect(api.createTenantInvitations(create)).rejects.toThrow(
    'INVITATION_BATCH',
  )
  respond(other)
  await expect(api.resendTenantInvitation(invitationId)).rejects.toThrow(
    'INVITATION_ID',
  )
})
