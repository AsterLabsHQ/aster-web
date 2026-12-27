import { readFileSync } from 'node:fs'
import { afterEach, expect, it, vi } from 'vitest'
import { connectInbox } from '@aster/transport/inbox'
import type { Notification } from '../../domains/inbox/src/api'
import { byDay } from '../../domains/inbox/src/days'
import { noticeTexts } from '../../domains/inbox/src/texts'
import { speak } from '../../packages/i18n/src/catalog'
import { loadTexts, type Locale } from '../../packages/i18n/src/index'
import { momentTexts } from '../../packages/i18n/src/moments'
import type { Message, Variables } from '../../packages/i18n/src/texts/inbox'
import type { Variables as Shared } from '../../packages/i18n/src/texts/shared'
import {
  CircleAlert,
  Clock,
  ListTodo,
  SquareCheck,
} from '../../packages/ui/src/icons'
import { messages, otherMessages } from '../browser/inbox'

const at = (id: string, ...time: [number, number, number, number]) =>
  ({
    id,
    kind: 'agent_completed',
    content: { title: '智能体执行完成' },
    mergeCount: 1,
    latestAt: new Date(...time).toISOString(),
  }) satisfies Notification
const named = (items: Notification[], today: [number, number, number]) => {
  const [year, month, day] = today
  return byDay(items, { year, month, day }).map(({ name, items: found }) => [
    name,
    ...found.map(({ id }) => id),
  ])
}

it('puts the messages below the day of the person', () => {
  const items = [
    at('late', 2027, 0, 1, 23),
    at('early', 2027, 0, 1, 0),
    at('before', 2026, 11, 31, 23),
    at('old', 2026, 11, 30, 23),
  ]
  expect(named(items, [2027, 1, 1])).toEqual([
    ['today', 'late', 'early'],
    ['yesterday', 'before'],
    ['earlier', 'old'],
  ])
  // A clock that is behind the server knows no tomorrow.
  expect(named(items.slice(0, 1), [2026, 12, 31])).toEqual([['today', 'late']])
  expect(named([], [2027, 1, 1])).toEqual([])
})

afterEach(() => {
  vi.unstubAllGlobals()
})

async function words(locale: Locale) {
  const texts = await loadTexts(locale, () => Error('offline'))
  await texts.later.get('items')?.()?.arriving
  return noticeTexts(
    speak<Message, Shared & Variables>(texts.instance.t),
    { space: () => 'Studio', project: () => 'Apollo' },
    locale,
    momentTexts(locale, { year: 2026, month: 12, day: 23 }),
  )
}

it('directs access requests to reviewers and their results to applicants', async () => {
  const describeNotice = await words('en')
  const base = { id: 'notice', latestAt: '2026-12-23T10:00:00Z', mergeCount: 1 }
  const notices: Notification[] = [
    {
      ...base,
      kind: 'space_access_review',
      spaceId: 'design',
      status: 'pending',
    },
    {
      ...base,
      kind: 'space_access_result',
      spaceId: 'design',
      status: 'approved',
    },
    {
      ...base,
      kind: 'project_access_review',
      projectId: 'apollo',
      status: 'pending',
    },
    {
      ...base,
      kind: 'project_access_result',
      projectId: 'apollo',
      status: 'rejected',
    },
  ]
  expect(notices.map((one) => describeNotice(one).destination)).toEqual([
    { spaceId: 'design', review: true },
    { spaceId: 'design', review: false },
    { projectId: 'apollo', review: true },
    { projectId: 'apollo', review: false },
  ])
})

async function read(items: readonly object[]) {
  vi.stubGlobal('fetch', () =>
    Promise.resolve(Response.json({ items, unreadCount: 1 })),
  )
  return (
    await connectInbox(() => 'csrf').listNotifications({ unreadOnly: false })
  ).items
}

it('uses the structured notices, including the dates and counts, in both languages', async () => {
  const en = await words('en')
  const zh = await words('zh-CN')
  const main = await read(messages)
  expect(main.map(en)).toMatchObject([
    {
      title:
        'Liam Chen mentioned you in “STORY-42 Export the plan as a spreadsheet”',
    },
    {
      title: '“Plan the launch” moved from Open to In progress',
      origin: 'Release robot · Apollo · 3 changes · Archived',
    },
    { title: 'Noor Haddad asks for access to Studio' },
    {
      title: 'An agent finished its work',
      details: 'STORY-42 Export the plan as a spreadsheet',
    },
    { title: '“An old idea” was deleted' },
    {
      title: 'Some rows could not be imported · plan.csv',
      details: '10 rows · 7 created · 2 failed · 1 skipped',
    },
  ])
  expect(main.map(zh).at(-1)).toMatchObject({
    title: 'plan.csv · 部分行未能导入',
    details: '共 10 行 · 已创建 7 行 · 失败 2 行 · 跳过 1 行',
  })
  const others = await read(otherMessages.map(([, one]) => one))
  expect(others.map((one) => en(one).title)).toEqual(
    otherMessages.map(([title]) => title),
  )
  expect(others.slice(-5).map((one) => en(one).icon)).toEqual([
    CircleAlert,
    SquareCheck,
    ListTodo,
    Clock,
    Clock,
  ])
  expect(others.slice(-5).map((one) => zh(one).title)).toEqual([
    '“STORY-42 Export the plan as a spreadsheet”有新的评审问题',
    '你已被指派为“STORY-42 Export the plan as a spreadsheet”的负责人',
    '你已被指派负责“STORY-42 Export the plan as a spreadsheet”的“Final review”节点',
    '“STORY-42 Export the plan as a spreadsheet”将于 2026年12月24日 到期',
    '“STORY-42 Export the plan as a spreadsheet”的“Final review”节点已逾期，原定于 2026年12月22日 到期',
  ])
})

const base = {
  projectId: 'apollo',
  id: 'n',
  latestAt: '2026-12-23T08:30:00Z',
  mergeCount: 1,
}
const workItem = { title: 'Launch' }
const server = '服务器标题'

it('words every followed event in the contract and retains a title when details are unavailable', async () => {
  const { components } = JSON.parse(
    readFileSync('packages/transport/contract/openapi.json', 'utf8'),
  ) as {
    components: {
      schemas: {
        MemberFollowedWorkItemNotification: {
          properties: { eventType: { enum: string[] } }
        }
      }
    }
  }
  const events =
    components.schemas.MemberFollowedWorkItemNotification.properties.eventType
      .enum
  const following = { ...base, kind: 'followed_work_item' }
  const items = await read(
    events.map((eventType) => ({
      ...following,
      eventType,
      content: { title: server, workItem },
    })),
  )
  for (const locale of ['en', 'zh-CN'] as const) {
    const say = await words(locale)
    const titles = items.map((one) => say(one).title)
    expect(new Set(titles).size).toBe(events.length)
    for (const title of titles) expect(title).toContain(workItem.title)
  }
  const en = await words('en')
  const hidden = await read([
    {
      ...following,
      eventType: 'work_item.deleted',
      content: { title: server },
    },
    {
      ...following,
      eventType: 'work_item.another_event',
      triggerActor: { kind: 'another_actor', name: 'Automation' },
      content: { title: server, workItem },
    },
  ])
  expect(hidden.map(en)).toMatchObject([
    { title: server },
    { title: server, origin: 'Automation · Apollo' },
  ])
})

it('distinguishes a hidden step name from an item deadline and rejects invalid dates', async () => {
  const en = await words('en')
  const one = {
    ...base,
    kind: 'work_item_due',
    recordId: '01981f3e-0000-7d3a-9c41-000000000001',
  }
  const due = { phase: 'due_soon', dueDate: '2026-12-24' }
  const content = {
    title: server,
    workItem,
    due,
    node: { nodeId: 'review', nodeAttempt: 1 },
  }
  const notices = await read([
    { ...one, content },
    {
      ...one,
      content: { ...content, due: { ...due, phase: 'another_phase' } },
    },
  ])
  expect(notices.map((notice) => en(notice).title)).toEqual([
    'A step in “Launch” is due on Dec 24, 2026',
    server,
  ])
  await expect(
    read([
      { ...one, content: { ...content, due: { ...due, dueDate: 'tomorrow' } } },
    ]),
  ).rejects.toThrow()
})
