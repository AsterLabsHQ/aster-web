import { expect, it } from 'vitest'
import type {
  MyWorkItem,
  WorkPage,
} from '../../domains/work-items/src/mine/api'
import { byDueDate, byProject } from '../../domains/work-items/src/mine/groups'
import { nodeTexts, rowsOf } from '../../domains/work-items/src/mine/rows'
import {
  stateFilters,
  stateOf,
  toggled,
} from '../../domains/work-items/src/mine/states'
import { speak } from '../../packages/i18n/src/catalog'
import { loadTexts, type Locale } from '../../packages/i18n/src/index'
import type { Variables as Shared } from '../../packages/i18n/src/texts/shared'
import type {
  Message,
  Variables,
} from '../../packages/i18n/src/texts/work-items'
import { formatCalendarDate } from '../../packages/ui/src/calendar'

const today = { year: 2026, month: 12, day: 31 }
const project = { id: 'web', spaceId: 'studio', name: 'Launch' }
function item(id: string, dueDate?: string): MyWorkItem {
  return {
    record: { id, title: id },
    project,
    typeName: 'Story',
    reasons: [{ kind: 'assignee' }],
    ...(dueDate !== undefined && { dueDate }),
  }
}

const thursday = item('today', '2026-12-31')
const friday = item('friday', '2027-01-01')
const saturday = item('saturday', '2027-01-02')
const sunday = item('sunday', '2027-01-03')
const monday = item('monday', '2027-01-04')
const first: WorkPage = {
  items: [item('late', '2026-12-30'), thursday, friday],
  dueDates: [
    { dueDate: '2026-12-01', count: 2 },
    { dueDate: '2026-12-30', count: 1 },
    { dueDate: '2026-12-31', count: 5 },
    { dueDate: '2027-01-01', count: 2 },
    { dueDate: '2027-01-02', count: 1 },
    { dueDate: '2027-01-03', count: 4 },
    { dueDate: '2027-01-04', count: 6 },
    { count: 9 },
  ],
  nextCursor: 'page-two',
}
const next: WorkPage = {
  items: [saturday, sunday, monday, item('undated')],
}

function dates(pages: readonly WorkPage[], weekStart: 0 | 1) {
  return byDueDate(pages, today, weekStart).map(({ period, count, items }) => [
    period,
    count,
    ...items.map(({ record }) => record.id),
  ])
}

it('shows groups only with rows, counted over all pages from the first answer', () => {
  expect(dates([], 1)).toEqual([])
  expect(dates([{ items: [] }], 0)).toEqual([])
  expect(dates([first], 1)).toEqual([
    ['overdue', 3, 'late'],
    ['today', 5, 'today'],
    ['week', 7, 'friday'],
  ])
})

it('ends the week on Sunday or Saturday across the year boundary', () => {
  const pages = [first, next]
  expect(dates(pages, 1)).toEqual([
    ['overdue', 3, 'late'],
    ['today', 5, 'today'],
    ['week', 7, 'friday', 'saturday', 'sunday'],
    ['later', 6, 'monday'],
    ['undated', 9, 'undated'],
  ])
  expect(dates(pages, 0)).toEqual([
    ['overdue', 3, 'late'],
    ['today', 5, 'today'],
    ['week', 3, 'friday', 'saturday'],
    ['later', 10, 'sunday', 'monday'],
    ['undated', 9, 'undated'],
  ])
  expect(
    byDueDate([first, next], { year: 2027, month: 1, day: 3 }, 1).map(
      ({ period }) => period,
    ),
  ).toEqual(['overdue', 'today', 'later', 'undated'])
})

it('counts work that moved into a group after the first page', () => {
  const { dueDates: _, ...unaware } = first
  expect(dates([{ ...unaware, dueDates: [] }, next], 1).at(-1)).toEqual([
    'undated',
    1,
    'undated',
  ])
})

it('never calls finished work overdue', async () => {
  const t = await words('en')
  const late = { ...first.items[0], statusCategory: 'done' }
  const display = {
    t,
    today,
    date: formatCalendarDate,
    weekStartsOn: 1,
    sameState: false,
    finishedLabel: t('mineFinished'),
    linkTo: () => ({ href: '', onFollow: () => undefined }),
    onOpen: () => undefined,
  } as const
  const pages = [first, { items: [{ ...friday, ...late }] }]
  const [all] = rowsOf(pages, 'dueDate', { ...display, includeCompleted: true })
  expect(all?.title).toBe('Earlier')
  expect(all?.rows.map(({ end }) => end?.tone)).toEqual(['danger', 'quiet'])
  const [open] = rowsOf([first], 'dueDate', {
    ...display,
    includeCompleted: false,
  })
  expect(open?.title).toBe('Overdue')
})

it('continues the same project across pages and keeps namesakes separate in server order', () => {
  const other = { ...sunday, project: { ...project, id: 'art' } }
  expect(
    byProject([{ items: [friday] }, { items: [saturday, other] }]),
  ).toEqual([
    { id: 'web', name: 'Launch', items: [friday, saturday] },
    { id: 'art', name: 'Launch', items: [other] },
  ])
})

async function words(locale: Locale) {
  const texts = await loadTexts(locale, () => Error('offline'))
  await texts.later.get('items')?.()?.arriving
  return speak<Message, Shared & Variables>(texts.instance.t)
}
const reasons = [
  { kind: 'assignee' },
  { kind: 'node', nodeName: 'Design review', dueDate: '2027-01-03' },
  { kind: 'node', nodeName: 'Copy', dueDate: '2026-12-31' },
  { kind: 'node', nodeName: 'Release' },
]
it('names only nodes, abbreviates after two and keeps every node date in the hint', async () => {
  const en = await words('en')
  const zh = await words('zh-CN')
  const date = (iso: string) => iso
  expect(
    nodeTexts([{ kind: 'assignee' }, { kind: 'new_kind' }], en, date),
  ).toBeUndefined()
  expect(nodeTexts(reasons.slice(0, 2), en, date)?.brief).toBe(
    'Node: Design review',
  )
  expect(nodeTexts(reasons.slice(0, 3), en, date)?.brief).toBe(
    'Nodes: Design review, Copy',
  )
  expect(nodeTexts(reasons, en, date)).toEqual({
    brief: 'Nodes: Design review, Copy and 1 more',
    full: 'Nodes: Design review (2027-01-03), Copy (2026-12-31), Release (No due date)',
  })
  expect(nodeTexts(reasons, zh, date)).toEqual({
    brief: '节点：Design review、Copy，另有 1 个',
    full: '节点：Design review（2027-01-03）、Copy（2026-12-31）、Release（无到期日）',
  })
})

it('uses the item date, the shared status palette and the record address for each row', async () => {
  const t = await words('en')
  const opened: string[] = []
  const [group] = rowsOf(
    [
      {
        items: [
          {
            ...thursday,
            reasons,
            statusName: 'Review',
            statusCategory: 'in_progress',
            statusColor: 'purple',
          },
          {
            ...friday,
            statusName: 'Closed',
            statusCategory: 'done',
            statusColor: 'brown',
          },
          item('undated'),
        ],
      },
    ],
    'project',
    {
      t,
      today,
      date: formatCalendarDate,
      weekStartsOn: 0,
      sameState: false,
      finishedLabel: t('mineFinished'),
      includeCompleted: false,
      linkTo: (space, id, record) => ({
        href: [space, id, record].join('/'),
        onFollow: () => {
          throw Error('Unexpected navigation')
        },
      }),
      onOpen: ({ projectId, recordId }) => {
        opened.push(projectId, recordId)
      },
    },
  )
  expect(group?.rows[0]).toMatchObject({
    facts: ['Story', 'Nodes: Design review, Copy and 1 more'],
    tag: { label: 'Review', hue: 'purple' },
    end: { text: '2026-12-31', tone: 'strong', full: 'Due today · 2026-12-31' },
    to: { href: 'studio/web/today' },
  })
  group?.rows[0]?.to?.onFollow()
  expect(opened).toEqual(['web', 'today'])
  expect(group?.rows[1]).toMatchObject({
    finished: true,
    tag: { label: 'Closed', hue: 'green' },
  })
  expect(group?.rows[2]?.tag).toBeUndefined()
  expect(group?.rows[2]?.end).toBeUndefined()
})

it('offers the states that divide the work and names what a node waits for', async () => {
  const t = await words('en')
  const none = {
    waitingForMe: 0,
    inProgress: 0,
    waitingForOthers: 0,
    pendingExecution: 0,
    frozen: 0,
  }
  const names = (...question: Parameters<typeof stateFilters>) =>
    stateFilters(...question).map(({ name }) => name)
  expect(names(undefined, [], t)).toEqual([])
  expect(names({ ...none, inProgress: 3 }, [], t)).toEqual([])
  expect(names({ ...none, inProgress: 3 }, ['frozen'], t)).toEqual([
    'Assigned to me 3',
    'Frozen 0',
  ])
  expect(names({ ...none, inProgress: 3, waitingForMe: 1 }, [], t)).toEqual([
    'Waiting for me 1',
    'Assigned to me 3',
  ])
  expect(toggled(['frozen'], 'waiting_for_me')).toEqual([
    'waiting_for_me',
    'frozen',
  ])
  expect(toggled(['frozen'], 'frozen')).toEqual([])
  const reason = (handlingState: string) => ({ kind: 'node', handlingState })
  expect(stateOf([reason('in_progress')], t)).toBeUndefined()
  expect(stateOf([reason('handed_over')], t)).toBeUndefined()
  expect(
    stateOf([reason('waiting_for_others'), reason('waiting_for_me')], t),
  ).toBe('Waiting for me')
})
