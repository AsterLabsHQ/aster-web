import type { Page } from '@playwright/test'
import { record, recordForm, recordId, serveRecord } from './records'
import { projects, types } from './session'

const idOf = (number: number) =>
  recordId.slice(0, -4) + String(number).padStart(4, '0')
const sprint = (
  number: number,
  title: string,
  state: 'planned' | 'active' | 'completed',
  more: object = {},
) => ({
  id: idOf(number),
  displayCode: 'SPRINT-' + String(number),
  title,
  typeId: 'sprint',
  status: state,
  state,
  itemCount: 0,
  completedItemCount: 0,
  estimateMinutes: 0,
  completedEstimateMinutes: 0,
  ...more,
})
export const sprintId = idOf(7)
export const nextId = idOf(8)
export const sprints = [
  sprint(7, 'Spring release', 'active', {
    startDate: '2026-12-14',
    dueDate: '2026-12-25',
    startedAt: '2026-12-14T08:00:00Z',
    itemCount: 7,
    completedItemCount: 3,
    estimateMinutes: 2400,
    completedEstimateMinutes: 960,
  }),
  sprint(8, 'Summer release', 'planned', {
    startDate: '2026-12-28',
    dueDate: '2027-01-08',
    itemCount: 2,
  }),
  sprint(6, 'Winter release', 'completed', {
    itemCount: 9,
    completedItemCount: 9,
    completedAt: '2026-12-11T16:00:00Z',
  }),
]

const item = (
  id: string,
  number: number,
  title: string,
  statusCategory: 'todo' | 'in_progress' | 'done' | 'terminated',
  scope: 'initial' | 'added' | 'removed',
  estimateMinutes?: number,
) => ({
  id,
  displayCode: 'STORY-' + String(number),
  title,
  typeId: 'story',
  status:
    statusCategory === 'done' || statusCategory === 'terminated'
      ? 'closed'
      : statusCategory === 'todo'
        ? 'open'
        : 'doing',
  statusCategory,
  scope,
  completed: statusCategory === 'done',
  ...(estimateMinutes !== undefined && { estimateMinutes }),
})
export const items = [
  item(record.id, 42, record.title, 'in_progress', 'initial', 480),
  item(idOf(43), 43, 'Check the captions', 'todo', 'initial', 240),
  item(idOf(44), 44, 'Draft the invitation', 'done', 'initial', 480),
  item(idOf(45), 45, 'Send invitations', 'todo', 'added', 240),
  item(idOf(46), 46, 'Publish the trailer', 'done', 'initial', 240),
  item(idOf(47), 47, 'Collect the assets', 'todo', 'initial', 480),
  item(idOf(48), 48, 'Book the venue', 'done', 'added', 240),
  item(idOf(49), 49, 'Print the posters', 'terminated', 'initial'),
  item(idOf(50), 50, 'Order the cake', 'todo', 'removed', 120),
]
const counts = [
  [7, 7],
  [7, 7],
  [6, 7],
  [7, 8],
  [6, 8],
  [undefined, 8],
  [undefined, 8],
  [5, 8],
  [5, 9],
  [4, 8],
] as const
const total = (itemCount: number, estimateMinutes: number) => ({
  itemCount,
  estimateMinutes,
})
export const report = {
  sprint: sprints[0],
  committed: total(7, 1920),
  added: total(2, 480),
  removed: total(1, 120),
  completed: total(3, 960),
  incomplete: total(4, 1440),
  items,
  dailyTrend: counts.map(([remaining, inScope], index) => ({
    date: '2026-12-' + String(14 + index),
    inScope,
    added: 0,
    removed: 0,
    ...(remaining !== undefined && {
      done: inScope - remaining,
      terminated: 0,
      remaining,
    }),
  })),
  currentThrough: '2026-12-23T10:00:00Z',
  timeZone: 'UTC',
  historyComplete: true,
}

const sprintType = {
  id: 'sprint',
  key: 'sprint',
  name: 'Sprint',
  isTask: false,
  fieldIds: [],
  roles: [],
  workflowIds: [],
  sprint: { itemRelationIds: ['in-sprint'] },
  fields: [],
  workflow: {
    initialStatusId: 'planned',
    statuses: [
      { id: 'planned', name: 'Planned', category: 'todo', color: 'gray' },
      { id: 'active', name: 'Running', category: 'in_progress', color: 'blue' },
      { id: 'completed', name: 'Over', category: 'done', color: 'green' },
    ],
    transitions: [],
  },
}

// A project with sprints. It remembers what was asked of them.
export async function serveSprints(page: Page, role = 'editor') {
  await serveRecord(page)
  const state = {
    report: structuredClone(report) as Omit<typeof report, 'sprint'> & {
      sprint: object
    },
    moves: [] as object[],
    refuse: undefined as { status: number; code: string } | undefined,
    skipped: 0,
    empty: false,
  }
  await page.route('/open/v1/projects/apollo/workspace', (route) =>
    route.fulfill({
      json: {
        project: projects[0],
        role,
        types: [
          ...types.map((type) => ({ ...type, workflow: record.workflow })),
          sprintType,
        ],
        modules: [
          { id: 'stories', typeId: 'story', name: 'Stories' },
          { id: 'sprints', typeId: 'sprint', name: 'Sprint list' },
        ],
        relations: [],
      },
    }),
  )
  await page.route('/open/v1/projects/apollo/sprints*', (route) => {
    const query = new URL(route.request().url()).searchParams
    const [wanted, cursor] = [query.get('state'), query.get('cursor')]
    const all = state.empty ? [] : sprints
    return route.fulfill({
      json:
        wanted !== null
          ? { items: all.filter((one) => one.state === wanted) }
          : cursor === null
            ? {
                items: all.slice(0, 2),
                ...(all.length > 2 && { nextCursor: 'over' }),
              }
            : { items: all.slice(2) },
    })
  })
  const base = '/open/v1/projects/apollo/records/' + sprintId
  await page.route(base, (route) =>
    route.fulfill({
      json: {
        ...record,
        id: sprintId,
        displayCode: 'SPRINT-7',
        title: 'Spring release',
        typeId: 'sprint',
        status: 'active',
        values: {},
      },
    }),
  )
  await page.route(base + '/detail-form', (route) =>
    route.fulfill({ json: { ...recordForm, typeId: 'sprint', fields: [] } }),
  )
  await page.route(base + '/history*', (route) =>
    route.fulfill({ json: { items: [] } }),
  )
  await page.route(base + '/comments*', (route) =>
    route.fulfill({ json: { items: [] } }),
  )
  await page.route(base + '/sprint-report*', (route) =>
    route.fulfill({ json: state.report }),
  )
  await page.route(base + ':move-sprint-items', async (route) => {
    state.moves.push(route.request().postDataJSON() as object)
    const { refuse } = state
    state.refuse = undefined
    if (refuse) {
      await route.fulfill({
        status: refuse.status,
        json: { code: refuse.code, message: '' },
      })
      return
    }
    const open = state.report.items.filter(
      (one) =>
        one.scope !== 'removed' &&
        ['todo', 'in_progress'].includes(one.statusCategory),
    )
    const [stays, goes] = [
      open.slice(0, state.skipped),
      open.slice(state.skipped),
    ]
    state.report = {
      ...state.report,
      incomplete: total(stays.length, 0),
      items: state.report.items.filter((one) => !goes.includes(one)),
    }
    await route.fulfill({
      json: {
        moved: goes.map(({ id }) => id),
        skipped: stays.map(({ id }) => ({
          id,
          code: 'forbidden',
          message: '',
        })),
        revision: 'e'.repeat(64),
      },
    })
  })
  return state
}
