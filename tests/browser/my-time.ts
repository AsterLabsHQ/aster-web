import type { Page } from '@playwright/test'
import { record, recordId, serveRecord } from './records'

const entry = (
  number: number,
  workDate: string,
  minutes: number,
  more: { description?: string; nodeId?: string; projectId?: string } = {},
) => ({
  id: recordId.slice(0, -4) + String(number).padStart(4, '0'),
  projectId: 'apollo',
  projectName: 'Apollo',
  recordId,
  recordTitle: record.title,
  memberId: 'maya',
  workDate,
  minutes,
  revision: 1,
  createdAt: '2026-12-20T09:00:00Z',
  updatedAt: '2026-12-20T09:00:00Z',
  ...more,
})

export const timeEntries = [
  entry(1, '2026-12-22', 480, { description: 'Checked the columns' }),
  entry(2, '2026-12-22', 90, { nodeId: 'design' }),
  // A project that the member may read no more.
  entry(3, '2026-12-21', 240, { projectId: 'gone' }),
]

function dayOf(workDate: string) {
  const weekday = new Date(workDate + 'T00:00:00Z').getUTCDay()
  const standardMinutes = weekday === 0 || weekday === 6 ? 0 : 480
  return {
    workDate,
    working: standardMinutes > 0,
    standardMinutes,
    // Away for the afternoon.
    availableMinutes: workDate === '2026-12-24' ? 240 : standardMinutes,
  }
}

export function timeOverview(
  startDate: string,
  endDate: string,
  entries = timeEntries,
) {
  const days: (ReturnType<typeof dayOf> & {
    actualMinutes: number
    entryCount: number
  })[] = []
  for (
    let time = Date.parse(startDate);
    time <= Date.parse(endDate);
    time += 86_400_000
  ) {
    const day = dayOf(new Date(time).toISOString().slice(0, 10))
    const own = entries.filter(({ workDate }) => workDate === day.workDate)
    days.push({
      ...day,
      actualMinutes: own.reduce((sum, { minutes }) => sum + minutes, 0),
      entryCount: own.length,
    })
  }
  const sum = (
    name: 'actualMinutes' | 'standardMinutes' | 'availableMinutes',
  ) => days.reduce((total, day) => total + day[name], 0)
  const [actual, available] = [sum('actualMinutes'), sum('availableMinutes')]
  return {
    startDate,
    endDate,
    calendarRevision: 1,
    standardDailyMinutes: 480,
    totalActualMinutes: actual,
    totalStandardMinutes: sum('standardMinutes'),
    totalAvailableMinutes: available,
    ...(available > 0 && {
      availableSaturationPercent: String((actual * 100) / available),
    }),
    entryCount: days.reduce((total, day) => total + day.entryCount, 0),
    days,
  }
}

export async function serveMyTime(page: Page) {
  await serveRecord(page)
  const state = {
    asked: [] as Record<string, string>[],
    entries: timeEntries,
    down: false,
  }
  await page.route('/open/v1/my-work/time-entries*', async (route) => {
    const params = Object.fromEntries(
      new URL(route.request().url()).searchParams,
    )
    state.asked.push(params)
    if (state.down) {
      await route.fulfill({ status: 503, json: { code: 'busy', message: '' } })
      return
    }
    const { startDate = '', endDate = '', cursor } = params
    const items = state.entries.filter(
      ({ workDate }) => workDate >= startDate && workDate <= endDate,
    )
    const { days, ...totals } = timeOverview(startDate, endDate, state.entries)
    await route.fulfill({
      json: {
        ...totals,
        days,
        items: cursor === undefined ? items.slice(0, 2) : items.slice(2),
        ...(cursor === undefined && items.length > 2 && { nextCursor: 'next' }),
      },
    })
  })
  return state
}
