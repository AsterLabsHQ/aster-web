import type { Page, Route } from '@playwright/test'
import { member } from './session'

export const recordId = '01981f3e-7b52-7d3a-9c41-3f2b6a1d5e90'
export const recordPath = '/s/design/p/apollo/r/' + recordId
const revision = (count: number) => count.toString(16).padStart(64, '0')

export const members = [
  { id: member.memberId, name: member.name, role: 'editor' },
  { id: 'liam', name: 'Liam Chen', role: 'editor' },
]
export const record = {
  id: recordId,
  displayCode: 'STORY-42',
  typeId: 'story',
  title: 'Export the plan as a spreadsheet',
  status: 'open',
  values: {
    area: 'web',
    due: '2027-03-05',
    effort: 90,
    share: 0.5,
    urgent: true,
    notes: 'Not shown yet',
    score: '12.50',
    link: 'https://example.com/plan',
    reviewers: ['liam'],
  },
  assigneeIds: [] as string[],
  hasNewWorkflowVersion: false,
  workflow: {
    initialStatusId: 'open',
    statuses: [
      { id: 'open', name: 'Open', category: 'todo' },
      { id: 'doing', name: 'In progress', category: 'in_progress' },
      { id: 'closed', name: 'Closed', category: 'done' },
    ],
    transitions: [
      { from: 'open', to: 'doing' },
      { from: 'doing', to: 'closed' },
    ],
  },
  revision: revision(1),
}
const field = (id: string, name: string, kind: string, more = {}) => ({
  id,
  key: id,
  name,
  kind,
  readOnly: false,
  ...more,
})
export const recordForm = {
  typeId: 'story',
  context: 'detail',
  configRevision: 1,
  requiredRoleIds: [],
  canAssignRoles: false,
  fields: [
    field('area', 'Area', 'select', {
      options: [
        { id: 'web', label: 'Web' },
        { id: 'app', label: 'App' },
      ],
    }),
    field('due', 'Due', 'date'),
    field('effort', 'Effort', 'number'),
    field('share', 'Share', 'percentage'),
    field('urgent', 'Urgent', 'boolean'),
    field('notes', 'Notes', 'rich_text'),
    field('score', 'Score', 'formula', {
      readOnly: true,
      formula: { resultKind: 'number', expression: { op: 'literal' } },
    }),
    field('link', 'Link', 'url'),
    field('reviewers', 'Reviewers', 'multi_member', { required: true }),
    field('goal', 'Goal', 'text'),
  ],
}
const comment = {
  id: '6f1c2a34-0b5d-4c8e-9a71-2d3e4f5a6b7c',
  recordId,
  body: 'Finance needs **every** column.',
  authorMemberId: 'liam',
  revision: 1,
  createdAt: '2026-12-01T09:30:00Z',
  updatedAt: '2026-12-01T09:30:00Z',
  mentionMemberIds: [],
}
export const comments = [comment]

type Body = Record<string, unknown> & { revision?: unknown }

// A server with one work item. It remembers what the page sends.
export async function serveRecord(page: Page) {
  const state = {
    record: structuredClone(record),
    comments: structuredClone(comments),
    seen: [] as Body[],
    keys: [] as (string | undefined)[],
    // The list of comments cannot be read.
    unread: false,
    // Answers the next change with this error.
    refuse: undefined as { status: number; code: string } | undefined,
  }
  let count = 1
  const base = '/open/v1/projects/apollo/records/' + recordId
  async function refused(route: Route) {
    const { refuse } = state
    if (!refuse) return false
    state.refuse = undefined
    await route.fulfill({
      status: refuse.status,
      json: { code: refuse.code, message: '' },
    })
    return true
  }
  function change() {
    count += 1
    state.record.revision = revision(count)
  }
  await page.route('/open/v1/projects/apollo/members', (route) =>
    route.fulfill({ json: { items: members } }),
  )
  await page.route(base + '/detail-form', (route) =>
    route.fulfill({ json: recordForm }),
  )
  await page.route(base, async (route) => {
    if (route.request().method() === 'GET') {
      await route.fulfill({ json: state.record })
      return
    }
    const body = route.request().postDataJSON() as Body
    state.seen.push(body)
    if (await refused(route)) return
    if (body.revision !== state.record.revision) {
      await route.fulfill({
        status: 409,
        json: { code: 'stale_revision', message: '' },
      })
      return
    }
    const { revision: _, values, ...rest } = body
    change()
    Object.assign(state.record, rest)
    for (const [id, value] of Object.entries(values ?? {}))
      if (value === null) Reflect.deleteProperty(state.record.values, id)
      else Reflect.set(state.record.values, id, value)
    await route.fulfill({ json: state.record })
  })
  await page.route(base + '/comments', async (route) => {
    if (route.request().method() === 'GET') {
      await route.fulfill(
        state.unread ? { status: 503 } : { json: { items: state.comments } },
      )
      return
    }
    state.keys.push(route.request().headers()['idempotency-key'])
    if (await refused(route)) return
    const { body } = route.request().postDataJSON() as { body: string }
    const added = {
      ...comment,
      id: '7a2d3b45-1c6e-4d9f-8b82-3e4f5a6b7c8d',
      body,
      authorMemberId: member.memberId,
    }
    state.comments.unshift(added)
    await route.fulfill({ status: 201, json: added })
  })
  return {
    state,
    // Somebody else changes the item.
    changeBehind: (title: string) => {
      change()
      state.record.title = title
    },
  }
}
