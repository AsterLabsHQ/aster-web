import type { Page, Route } from '@playwright/test'
import { member } from './session'

export const recordId = '01981f3e-7b52-7d3a-9c41-3f2b6a1d5e90'
export const recordPath = '/s/design/p/apollo/r/' + recordId
const revision = (count: number) => count.toString(16).padStart(64, '0')

export const members = [
  {
    id: member.memberId,
    name: member.name,
    role: 'editor',
    kind: 'human',
    disabled: false,
  },
  {
    id: 'liam',
    name: 'Liam Chen',
    role: 'editor',
    kind: 'human',
    disabled: false,
  },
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
    notes: 'Finance needs the file **every Friday**.',
    labels: ['Export'],
    parts: [{ count: 2 }],
    score: '12.50',
    link: 'https://example.com/plan',
    reviewers: ['liam'],
  },
  assigneeIds: [] as string[],
  hasNewWorkflowVersion: false,
  workflow: {
    initialStatusId: 'open',
    statuses: [
      { id: 'open', name: 'Open', category: 'todo' as const },
      { id: 'doing', name: 'In progress', category: 'in_progress' as const },
      { id: 'closed', name: 'Closed', category: 'done' as const },
    ],
    transitions: [
      { from: 'open', to: 'doing' },
      { from: 'doing', to: 'closed' },
    ],
  },
  // What closing it needs.
  flowTransitions: [
    { from: 'open', to: 'doing' },
    {
      from: 'doing',
      to: 'closed',
      form: {
        id: 'close',
        name: 'Close the story',
        fields: [
          {
            id: 'reason',
            key: 'reason',
            name: 'Reason',
            kind: 'text',
            required: true,
          },
          { id: 'due', key: 'due', name: 'Due', kind: 'date' },
          { id: 'effort', key: 'effort', name: 'Effort', kind: 'number' },
          { id: 'labels', key: 'labels', name: 'Labels', kind: 'tags' },
          { id: 'notes', key: 'notes', name: 'Notes', kind: 'rich_text' },
        ],
      },
    },
  ],
  revision: revision(1),
}
const field = (
  id: string,
  name: string,
  kind: string,
  more: {
    options?: { id: string; label: string; color: string; disabled?: boolean }[]
    [key: string]: unknown
  } = {},
) => ({
  id,
  key: id,
  name,
  kind,
  readOnly: false,
  ...more,
})
// Who the people are for the item.
const roles = {
  roleDefinitions: [
    { id: 'lead', key: 'lead', name: 'Lead' },
    { id: 'tester', key: 'tester', name: 'Tester', multiple: true },
  ],
  roleAssignments: { lead: [member.memberId] } as Record<string, string[]>,
}
export const recordForm = {
  typeId: 'story',
  recordRevision: record.revision,
  context: 'detail',
  followed: false,
  followerCount: 0,
  lifecycleActions: [],
  configRevision: 1,
  requiredRoleIds: [],
  canAssignRoles: false,
  fields: [
    field('area', 'Area', 'select', {
      options: [
        { id: 'web', label: 'Web', color: 'purple' },
        { id: 'app', label: 'App', color: 'teal', disabled: false },
      ],
    }),
    field('due', 'Due', 'date'),
    field('effort', 'Effort', 'number'),
    field('share', 'Share', 'percentage'),
    field('urgent', 'Urgent', 'boolean'),
    field('notes', 'Notes', 'rich_text'),
    field('score', 'Score', 'formula', {
      readOnly: true,
      formula: {
        resultKind: 'number',
        expression: { op: 'literal', kind: 'number', value: '12.50' },
      },
    }),
    field('link', 'Link', 'url'),
    field('reviewers', 'Reviewers', 'multi_member', { required: true }),
    field('goal', 'Goal', 'text'),
    field('labels', 'Labels', 'tags'),
    // The page has nothing for this kind yet.
    field('parts', 'Parts', 'compound', {
      children: [{ id: 'count', name: 'Count', kind: 'number' }],
    }),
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
const oldest = {
  ...comment,
  id: '5e0b1923-0a4c-4b7d-8960-1c2d3e4f5a6b',
  body: 'Which columns?',
  createdAt: '2026-11-30T12:00:00Z',
  updatedAt: '2026-11-30T12:00:00Z',
}

const maya = { id: member.memberId, name: member.name, kind: 'member' }
// The newest first.
export const history = [
  {
    id: 'e5',
    type: 'work_item.status_changed',
    occurredAt: '2026-12-02T08:00:00Z',
    actor: maya,
    data: { previousStatus: 'doing', status: 'open' },
  },
  {
    id: 'e4',
    type: 'work_item.updated',
    occurredAt: '2026-12-01T10:00:00Z',
    actor: { id: 'liam', name: 'Liam Chen', kind: 'member' },
    data: { titleChanged: true, fieldIds: ['effort', 'reviewers', 'notes'] },
    changes: [
      { field: 'title', before: 'Export', after: record.title },
      { field: 'value', fieldId: 'effort', before: null, after: 90 },
      { field: 'value', fieldId: 'reviewers', before: null, after: ['liam'] },
      {
        field: 'value',
        fieldId: 'notes',
        before: null,
        after: 'Finance needs the file.',
      },
    ],
  },
  {
    id: 'e3',
    type: 'work_item.comment_created',
    occurredAt: '2026-12-01T09:30:00Z',
    actor: { id: 'liam', name: 'Liam Chen', kind: 'member' },
    data: {},
  },
  {
    id: 'e2',
    type: 'work_item.updated',
    occurredAt: '2026-12-01T09:00:00Z',
    actor: { id: 'rule', name: 'Due date rule', kind: 'system' },
    data: { titleChanged: false, fieldIds: ['due'] },
    changes: [
      { field: 'value', fieldId: 'due', before: null, after: '2027-03-05' },
    ],
  },
]
const created = {
  id: 'e1',
  type: 'work_item.created',
  occurredAt: '2026-11-30T09:00:00Z',
  actor: maya,
  data: {},
}

type Body = Record<string, unknown> & {
  revision?: unknown
  values?: object
  transitionValues?: object
}

// A server with one work item. It remembers what the page sends.
export async function serveRecord(page: Page) {
  const initial: typeof record & typeof roles & { archivedAt?: string } =
    structuredClone({ ...record, ...roles })
  const state = {
    record: initial,
    comments: structuredClone(comments),
    seen: [] as Body[],
    keys: [] as (string | undefined)[],
    // The next changes wait for it.
    hold: undefined as Promise<void> | undefined,
    // Only an administrator of the project can.
    canAssignRoles: false,
    // How the project arranges the fields.
    detailLayout: undefined as { tabs: unknown[] } | undefined,
    // Nothing can be read.
    unread: false,
    // How often the older comments were asked for.
    older: 0,
    corrections: 0,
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
    route.fulfill({
      json: {
        ...recordForm,
        recordRevision: state.record.revision,
        canAssignRoles: state.canAssignRoles,
        detailLayout: state.detailLayout,
      },
    }),
  )
  await page.route(base, async (route) => {
    if (route.request().method() === 'GET') {
      await route.fulfill(
        state.unread
          ? { status: 503 }
          : state.record.archivedAt !== undefined
            ? {
                status: 404,
                json: { code: 'record_not_found', message: 'Item not found' },
              }
            : { json: state.record },
      )
      return
    }
    const body = route.request().postDataJSON() as Body
    state.seen.push(body)
    await state.hold
    if (await refused(route)) return
    if (body.revision !== state.record.revision) {
      await route.fulfill({
        status: 409,
        json: { code: 'stale_revision', message: '' },
      })
      return
    }
    const { revision: _, values, transitionValues, ...rest } = body
    change()
    Object.assign(state.record, rest)
    for (const [id, value] of Object.entries({
      ...values,
      ...transitionValues,
    }))
      if (value === null) Reflect.deleteProperty(state.record.values, id)
      else Reflect.set(state.record.values, id, value)
    await route.fulfill({ json: state.record })
  })
  // Two pages. The glob covers the cursor of the second one.
  await page.route(base + '/history*', (route) =>
    route.fulfill({
      json: new URL(route.request().url()).searchParams.has('cursor')
        ? { items: [created] }
        : { items: history, nextCursor: 'older' },
    }),
  )
  await page.route(base + '/comments*', async (route) => {
    if (route.request().method() === 'GET') {
      const older = new URL(route.request().url()).searchParams.has('cursor')
      if (older) state.older += 1
      await route.fulfill(
        state.unread
          ? { status: 503 }
          : {
              json: older
                ? { items: [oldest] }
                : { items: state.comments, nextCursor: 'older' },
            },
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
      createdAt: '2026-12-03T09:00:00Z',
      updatedAt: '2026-12-03T09:00:00Z',
    }
    state.comments.unshift(added)
    await route.fulfill({ status: 201, json: added })
  })
  await page.route(base + '/comments/*', async (route) => {
    const { body, revision: seen } = route.request().postDataJSON() as {
      body: string
      revision: number
    }
    state.corrections += 1
    await state.hold
    if (await refused(route)) return
    const found = state.comments.find(({ id }) =>
      route.request().url().endsWith(id),
    )
    if (!found || found.revision !== seen) {
      await route.fulfill({
        status: 409,
        json: { code: 'stale_revision', message: '' },
      })
      return
    }
    found.body = body
    found.revision += 1
    found.updatedAt = '2026-12-03T10:00:00Z'
    await route.fulfill({ json: found })
  })
  return {
    state,
    // The next changes wait until the answer comes.
    holdChanges: () => {
      const release: (() => void)[] = []
      state.hold = new Promise((resolve) => release.push(resolve))
      return () => {
        state.hold = undefined
        release[0]?.()
      }
    },
    // Somebody else changes the item.
    changeBehind: (more: object) => {
      change()
      Object.assign(state.record, more)
    },
  }
}
