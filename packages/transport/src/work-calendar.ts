import * as z from 'zod/mini'
import type { operations } from './contract'
import { distinct } from './fields'
import { createTransport, type Cancellation, type Token } from './index'
import {
  moment,
  positiveRevision,
  read,
  send,
  type Body,
  type Registry,
  type Schemas,
} from './operations'
import {
  dailyMinutes,
  daysIn,
  remainingMinutes,
  revision,
  withinYear,
} from './working-days'

const region = z.string().check(z.regex(/^[A-Z]{2}(-[A-Z0-9]{1,10})?$/))
const year = z.int().check(z.gte(1970), z.lte(2100))
const date = z.iso.date()
const day = { date, working: z.boolean() }
const rule = z
  .strictObject({
    ...day,
    repeatEveryDays: z.exactOptional(z.int().check(z.gte(1), z.lte(366))),
    untilDate: z.exactOptional(date),
  })
  .check(
    z.refine(
      ({ date, repeatEveryDays, untilDate }) =>
        untilDate === undefined ||
        (repeatEveryDays !== undefined && untilDate >= date),
    ),
  )
const settings = {
  revision,
  workingWeekdays: z.array(z.int().check(z.gte(1), z.lte(7))).check(
    z.minLength(1),
    z.maxLength(7),
    z.refine((values) => new Set(values).size === values.length),
  ),
  holidayRegion: z.exactOptional(z.union([region, z.literal('')])),
  rules: z.exactOptional(z.array(rule).check(z.maxLength(100))),
}
const calendar = z.strictObject({
  ...settings,
  standardDailyMinutes: dailyMinutes,
  dailyWorkTimeLimitMinutes: z.exactOptional(dailyMinutes),
  canEdit: z.exactOptional(z.boolean()),
}) satisfies z.ZodMiniType<Schemas['TenantWorkCalendar']>
const draft = z.strictObject({
  ...settings,
  standardDailyMinutes: z.exactOptional(dailyMinutes),
  dailyWorkTimeLimitMinutes: z.exactOptional(remainingMinutes),
}) satisfies z.ZodMiniType<Body<'updateTenantWorkCalendar'>>
type Draft = Omit<z.infer<typeof draft>, 'workingWeekdays' | 'rules'> & {
  workingWeekdays: readonly number[]
  rules?: readonly Schemas['WorkCalendarRule'][]
}
type Range = { startDate: string; endDate: string; calendar?: Draft }
const range = z
  .strictObject({
    startDate: date,
    endDate: date,
    calendar: z.exactOptional(draft),
  })
  .check(z.refine(withinYear)) satisfies z.ZodMiniType<
  Body<'previewTenantWorkCalendar'>
>
const preview = z.object({
  revision,
  holidayRegion: z.exactOptional(region),
  holidayDataMissing: z.exactOptional(z.boolean()),
  missingHolidayYears: z.exactOptional(z.array(year)),
  days: z
    .array(
      z.object({
        ...day,
        source: z.enum(['weekday', 'holiday', 'rule']),
        holidayName: z.exactOptional(z.string()),
      }),
    )
    .check(z.maxLength(366)),
}) satisfies z.ZodMiniType<
  operations['previewTenantWorkCalendar']['responses'][200]['content']['application/json']
>

const dataset = { region, year, revision: positiveRevision, updatedAt: moment }
const summary = z.strictObject({
  ...dataset,
  dayCount: z.int().check(z.gte(0), z.lte(366)),
}) satisfies z.ZodMiniType<Schemas['HolidayCalendarSummary']>
const collections = z.object({
  calendars: z
    .array(summary)
    .check(
      z.refine((rows) =>
        distinct(rows.map((row) => row.region + '/' + String(row.year))),
      ),
    ),
})
const holidays = z.strictObject({
  ...dataset,
  days: z
    .array(
      z.strictObject({
        ...day,
        name: z.string().check(z.minLength(1), z.maxLength(120)),
      }),
    )
    .check(
      z.maxLength(366),
      z.refine((days) => distinct(days.map((one) => one.date))),
    ),
}) satisfies z.ZodMiniType<Schemas['HolidayCalendar']>

const path = '/open/v1/tenant/work-calendar'
const regions = '/open/v1/holiday-calendars'
const registry: Registry = [
  ['getTenantWorkCalendar', read(path)],
  [
    'updateTenantWorkCalendar',
    {
      ...send('PUT', path, draft),
      preconditions: ['draftRevision'],
      conflicts: { stale_work_calendar_revision: 'diff' },
    },
  ],
  ['previewTenantWorkCalendar', send('POST', path + ':preview', range)],
  ['listHolidayCalendars', read(regions)],
  ['getHolidayCalendar', read(regions + '/{region}/{year}')],
]
export function connectWorkCalendar(token: Token) {
  const request = createTransport(registry, token)
  return {
    async getTenantWorkCalendar(signal: Cancellation) {
      const { value } = await request('getTenantWorkCalendar', { signal })
      return calendar.parse(value)
    },
    async updateTenantWorkCalendar(body: Draft) {
      const { value } = await request('updateTenantWorkCalendar', { body })
      return calendar.parse(value)
    },
    async previewTenantWorkCalendar(body: Range, signal: Cancellation) {
      const { value } = await request('previewTenantWorkCalendar', {
        body,
        signal,
      })
      const result = preview.parse(value)
      const { days } = result
      if (
        days.length !== daysIn(body) ||
        days[0]?.date !== body.startDate ||
        days.at(-1)?.date !== body.endDate ||
        days.some((one, i) => {
          const next = days.at(i + 1)
          return next !== undefined && one.date >= next.date
        })
      )
        throw new Error('CALENDAR_RANGE')
      return result
    },
    async listHolidayCalendars(signal: Cancellation) {
      const { value } = await request('listHolidayCalendars', { signal })
      return collections.parse(value).calendars
    },
    async getHolidayCalendar(
      code: string,
      requestedYear: number,
      signal: Cancellation,
    ) {
      const { value } = await request('getHolidayCalendar', {
        params: {
          region: region.parse(code),
          year: String(year.parse(requestedYear)),
        },
        signal,
      })
      const result = holidays.parse(value)
      if (
        result.region !== code ||
        result.year !== requestedYear ||
        result.days.some(
          (one) => !one.date.startsWith(String(requestedYear) + '-'),
        )
      )
        throw new Error('HOLIDAY_CALENDAR')
      return result
    },
  }
}
