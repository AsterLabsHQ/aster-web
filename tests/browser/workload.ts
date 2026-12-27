import type { Page } from '@playwright/test'
import { recordId, record } from './records'
import { member, modules, relations, types } from './session'

const other = '01981f3e-7b52-7d3a-9c41-3f2b6a1d5e91'
const third = '01981f3e-7b52-7d3a-9c41-3f2b6a1d5e92'
export const people = [
  {
    id: member.memberId,
    name: member.name,
    role: 'member',
    kind: 'human',
    disabled: false,
  },
  {
    id: 'liam',
    name: 'Liam Chen',
    role: 'member',
    kind: 'human',
    disabled: false,
  },
  {
    id: 'noor',
    name: 'Noor Haddad',
    role: 'member',
    kind: 'human',
    disabled: false,
  },
]
type Question = {
  memberIds?: string[]
  dateRange: { startDate: string; endDate: string }
  search?: string
  onlyScheduledMembers: boolean
  memberSort: string
  cursor?: string
}

// More people than the window shows, each with two bars on the same days.
export const crowd = Array.from({ length: 30 }, (_, index) => ({
  id: `one-of-many-${String(index)}`,
  name: `Person ${String(index + 1)}`,
  role: 'member',
  kind: 'human',
  disabled: false,
}))
const apollo = { projectId: 'apollo', projectName: 'Apollo' }
const voyager = { projectId: 'voyager', projectName: 'Voyager' }
function summary(index: number, counts: object) {
  const person = people[index]
  return { memberId: person?.id, name: person?.name, ...counts }
}
const item = (memberId: string, more: object) => ({
  memberId,
  status: 'open',
  statusCategory: 'todo',
  recordTypeId: 'story',
  recordTypeName: 'Story',
  parentRecordId: recordId,
  recordId,
  recordTitle: record.title,
  kind: 'work_item',
  name: record.title,
  scheduleStatus: 'scheduled',
  ...more,
})
export const workloadPages = [
  {
    members: [
      summary(0, {
        scheduledCount: 2,
        scheduledWorkItemCount: 2,
        incompleteCount: 0,
        unscheduledCount: 1,
        allocatedMinutes: '1230',
        dailyMinutes: [240],
      }),
    ],
    items: [
      item('maya', {
        ...apollo,
        estimatedMinutes: 1230,
        segments: [{ startDate: '2026-12-21', dueDate: '2026-12-25' }],
      }),
      // On the same days, so it stands below the first one.
      item('maya', {
        ...apollo,
        recordId: third,
        recordTitle: 'Write the plan',
        name: 'Write the plan',
        segments: [{ startDate: '2026-12-22' }],
      }),
      item('maya', {
        ...voyager,
        recordId: other,
        recordTitle: 'Plan the launch',
        scheduleStatus: 'unscheduled',
        segments: [],
      }),
    ],
    days: [{ date: '2026-12-21', working: true, availableMinutes: 480 }],
    nextCursor: 'second',
  },
  {
    members: [
      summary(1, {
        scheduledCount: 1,
        scheduledWorkItemCount: 1,
        incompleteCount: 0,
        unscheduledCount: 0,
        allocatedMinutes: '480.5',
      }),
    ],
    items: [
      item('liam', {
        ...voyager,
        recordId: other,
        recordTitle: 'Plan the launch',
        kind: 'node',
        status: 'active',
        statusCategory: 'in_progress',
        nodeId: 'design',
        name: 'Design',
        estimatedMinutes: 480,
        segments: [{ startDate: '2026-12-23', dueDate: '2026-12-29' }],
      }),
    ],
  },
]
const crowdPage = {
  members: crowd.map(({ id, name }) => ({
    memberId: id,
    name,
    scheduledCount: 2,
    scheduledWorkItemCount: 2,
    incompleteCount: 0,
    unscheduledCount: 0,
  })),
  items: crowd.flatMap(({ id }, index) =>
    [0, 1].map((place) => {
      // The item with a page of its own is far down.
      const own = index === 20 && place === 0
      const name = own
        ? record.title
        : `Work ${String(index + 1)}.${String(place)}`
      return item(id, {
        ...apollo,
        recordId: own
          ? recordId
          : third.slice(0, -4) + String(1000 + index * 2 + place),
        recordTitle: name,
        name,
        segments: [{ startDate: '2026-12-21', dueDate: '2026-12-25' }],
      })
    }),
  ),
  days: [],
}
function dates({ startDate, endDate }: Question['dateRange']) {
  const days = []
  for (
    let time = Date.parse(startDate);
    time <= Date.parse(endDate);
    time += 86_400_000
  ) {
    const date = new Date(time)
    const working = date.getUTCDay() % 6 !== 0
    days.push({
      date: date.toISOString().slice(0, 10),
      working,
      availableMinutes: working ? 480 : 0,
    })
  }
  return days
}

// Maya has too much to do on the second day.
const daily = new Map([
  ['2026-12-21', 240],
  ['2026-12-22', 600],
  ['2026-12-23', 390],
])

// A server with the work of three people. It remembers what the page asks.
export async function serveWorkload(page: Page, crowded = false) {
  const state = {
    questions: [] as Question[],
    // The next page of an answer fails.
    broken: false,
    // Nothing can be read.
    unread: false,
    // The work of each person of the crowd.
    minutes: '960',
  }
  await page.route('/open/v1/spaces/design/members', (route) =>
    route.fulfill({ json: { items: crowded ? crowd : people } }),
  )
  // The people of a space also work for another one.
  await page.route('/open/v1/projects/voyager/workspace', (route) =>
    route.fulfill({
      json: {
        project: { id: 'voyager', name: 'Voyager', spaceId: 'studio' },
        role: 'editor',
        types,
        modules,
        relations,
      },
    }),
  )
  await page.route('/open/v1/projects/voyager/members', (route) =>
    route.fulfill({
      json: { items: people.map((person) => ({ ...person, role: 'editor' })) },
    }),
  )
  // Somebody may hide an item between two answers.
  await page.route('/open/v1/projects/voyager/records/**', (route) =>
    route.fulfill({ status: 404, json: { code: 'not_found', message: '' } }),
  )
  await page.route(
    '/open/v1/spaces/design/workload-timeline:query',
    async (route) => {
      const question = route.request().postDataJSON() as Question
      state.questions.push(question)
      if (state.unread || (state.broken && question.cursor !== undefined)) {
        await route.fulfill({
          status: 503,
          json: { code: 'busy', message: '' },
        })
        return
      }
      const { memberIds, dateRange, cursor, search = '' } = question
      const [first, second] = crowded ? [crowdPage] : workloadPages
      const { members, items, ...rest } =
        (cursor === undefined ? first : second) ?? workloadPages[0] ?? {}
      const found = (items ?? []).filter(
        ({ memberId, recordTitle }) =>
          (memberIds === undefined || memberIds.includes(memberId)) &&
          recordTitle.includes(search),
      )
      const days = dates(dateRange)
      await route.fulfill({
        json: {
          ...rest,
          calendarRevision: 1,
          dateRange,
          days,
          members: (members ?? [])
            .filter(({ memberId }) =>
              found.some((one) => one.memberId === memberId),
            )
            .map((one) =>
              crowded
                ? { ...one, allocatedMinutes: state.minutes }
                : {
                    ...one,
                    dailyMinutes: days.map(({ date }) =>
                      one.memberId === 'maya' ? (daily.get(date) ?? 0) : 0,
                    ),
                  },
            ),
          items: found,
        },
      })
    },
  )
  return state
}
