import type { Page } from '@playwright/test'
import { recordId } from './records'

const id = (index: number) =>
  '01981f3e-0000-7d3a-9c41-' + index.toString(16).padStart(12, '0')
const maya = { kind: 'member', id: 'maya', name: 'Maya Patel' }
const liam = { kind: 'member', id: 'liam', name: 'Liam Chen' }
const base = {
  projectId: 'apollo',
  recordId,
  actionable: false,
  mergeCount: 1,
}
const link = { projectId: 'apollo', workItemId: recordId }
type Message = Record<string, unknown> & {
  id: string
  mergeCount: number
  readAt?: string
}

// One message of each look, the newest first.
export const messages: readonly Message[] = [
  {
    ...base,
    id: id(1),
    kind: 'comment_mention',
    eventType: 'work_item.comment_mentioned',
    triggerActor: liam,
    content: {
      title: 'Liam Chen mentioned you in “Export the plan as a spreadsheet”',
      paragraphs: ['Can you check the columns before Friday?'],
      link: { ...link, commentId: id(90) },
    },
    createdAt: '2026-12-23T08:40:00Z',
    latestAt: '2026-12-23T08:40:00Z',
  },
  {
    ...base,
    id: id(2),
    kind: 'followed_work_item',
    eventType: 'work_item.status_changed',
    triggerActor: { kind: 'application', name: 'Release robot' },
    mergeCount: 3,
    content: {
      title: 'The status of “Plan the launch” changed',
      fields: [
        { label: 'From', value: 'Open' },
        { label: 'To', value: 'In progress' },
      ],
      link: { ...link, archived: true },
    },
    createdAt: '2026-12-23T07:00:00Z',
    latestAt: '2026-12-23T07:05:00Z',
  },
  {
    id: id(3),
    kind: 'space_access_review',
    spaceId: 'studio',
    requestId: id(91),
    status: 'pending',
    actionable: true,
    mergeCount: 1,
    triggerActor: { kind: 'member', id: 'noor', name: 'Noor Haddad' },
    createdAt: '2026-12-22T09:00:00Z',
    latestAt: '2026-12-22T09:00:00Z',
  },
  {
    ...base,
    id: id(4),
    kind: 'agent_completed',
    eventType: 'agent_run.completed',
    runId: id(92),
    activitySeq: 4,
    content: { title: '智能体执行完成' },
    createdAt: '2026-12-22T08:00:00Z',
    latestAt: '2026-12-22T08:00:00Z',
    readAt: '2026-12-22T08:30:00Z',
  },
  {
    ...base,
    id: id(5),
    kind: 'followed_work_item',
    eventType: 'work_item.deleted',
    triggerActor: maya,
    content: {
      title: '“An old idea” was deleted',
      link: { ...link, recycleBin: true },
    },
    createdAt: '2026-12-04T08:00:00Z',
    latestAt: '2026-12-04T08:00:00Z',
    readAt: '2026-12-04T08:30:00Z',
  },
  {
    id: id(6),
    kind: 'record_import_completed',
    projectId: 'voyager',
    importId: id(93),
    eventType: 'work_item.import_completed',
    status: 'partially_succeeded',
    actionable: false,
    mergeCount: 1,
    content: { title: 'The import of plan.csv ended' },
    createdAt: '2025-11-02T08:00:00Z',
    latestAt: '2025-11-02T08:00:00Z',
    readAt: '2025-11-02T09:00:00Z',
  },
]
// The other kinds, with what the page says about them.
const space = { spaceId: 'studio', requestId: id(94), actionable: false }
const moment = '2026-12-23T08:00:00Z'
const when = { mergeCount: 1, createdAt: moment, latestAt: moment }
const agent = {
  ...base,
  ...when,
  actionable: true,
  runId: id(95),
  activitySeq: 1,
}
export const otherMessages: readonly (readonly [string, Message])[] = [
  [
    'Your request for access to Studio was approved',
    {
      ...space,
      ...when,
      id: id(11),
      kind: 'space_access_result',
      status: 'approved',
    },
  ],
  [
    'Your request for access to Studio was declined',
    {
      ...space,
      ...when,
      id: id(12),
      kind: 'space_access_result',
      status: 'rejected',
    },
  ],
  [
    'Your request for access to Studio was replaced by a newer one',
    {
      ...space,
      ...when,
      id: id(13),
      kind: 'space_access_result',
      status: 'superseded',
    },
  ],
  [
    'An agent asks you a question',
    {
      ...agent,
      id: id(14),
      kind: 'agent_question',
      eventType: 'agent_run.waiting_approval',
      content: { title: '智能体有问题' },
    },
  ],
  [
    'An agent could not finish its work',
    {
      ...agent,
      id: id(15),
      kind: 'agent_failed',
      eventType: 'agent_run.failed',
      content: { title: '智能体执行失败' },
    },
  ],
  [
    'Your sign-off no longer counts',
    { ...base, ...when, id: id(16), kind: 'node_consent_revoked' },
  ],
  ...(
    [
      ['automation_work_item', 'A rule moved “Plan the launch”'],
      ['metric_digest', 'The numbers of this week'],
      ['review_issue', 'A note on “Plan the launch”'],
    ] as const
  ).map(
    ([kind, title], index) =>
      [
        title,
        { ...base, ...when, id: id(17 + index), kind, content: { title } },
      ] as const,
  ),
]
export const mention = (index: number): Message => ({
  ...base,
  id: id(1000 + index),
  kind: 'comment_mention',
  eventType: 'work_item.comment_mentioned',
  triggerActor: liam,
  content: { title: 'Message ' + String(index), link },
  createdAt: '2026-12-01T08:00:00Z',
  latestAt: '2026-12-01T08:00:00Z',
})

// The part of the server that keeps the messages of the member.
export async function serveInbox(page: Page, first = messages) {
  const state = {
    messages: [...first],
    // What the page marked, in the order of its requests.
    marked: [] as { id: string; mergeCount: number }[][],
    // The page cannot read or mark anything.
    down: false,
  }
  const waiting = () =>
    state.messages.filter(({ readAt }) => readAt === undefined)
  function mark(seen: { id: string; mergeCount: number }[]) {
    state.marked.push(seen)
    let markedCount = 0
    state.messages = state.messages.map((one) => {
      // Something new happened since the person saw it.
      const known = seen.find(
        (item) => item.id === one.id && item.mergeCount === one.mergeCount,
      )
      if (!known || one.readAt !== undefined) return one
      markedCount += 1
      return { ...one, readAt: '2026-12-23T10:00:00Z' }
    })
    return { markedCount }
  }
  const path = '/open/v1/me/notifications'
  await page.route(
    (url) => url.pathname.startsWith(path),
    async (route) => {
      const request = route.request()
      const { pathname, searchParams } = new URL(request.url())
      if (state.down) {
        await route.fulfill({ status: 503 })
        return
      }
      const action = pathname.slice(path.length)
      const body = request.postDataJSON() as {
        items: { id: string; mergeCount: number }[]
        mergeCount: number
      } | null
      if (action === '/unread-count') {
        await route.fulfill({ json: { unreadCount: waiting().length } })
        return
      }
      if (action === ':mark-all-read') {
        await route.fulfill({ json: mark(body?.items ?? []) })
        return
      }
      if (body) {
        const one = action.slice(1, -':read'.length)
        mark([{ id: one, mergeCount: body.mergeCount }])
        await route.fulfill({
          json: state.messages.find((message) => message.id === one),
        })
        return
      }
      // A cursor names the last message, so what somebody reads moves nothing.
      const cursor = searchParams.get('cursor')
      const all = state.messages
        .slice(state.messages.findIndex((one) => one.id === cursor) + 1)
        .filter(
          ({ readAt }) =>
            readAt === undefined || searchParams.get('unreadOnly') !== 'true',
        )
      const limit = Number(searchParams.get('limit'))
      await route.fulfill({
        json: {
          items: all.slice(0, limit),
          ...(all.length > limit && { nextCursor: all[limit - 1]?.id }),
          unreadCount: waiting().length,
        },
      })
    },
  )
  return state
}
