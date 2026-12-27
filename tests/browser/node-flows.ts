import { expect, type Page } from '@playwright/test'
import { recordId, recordPath, serveRecord } from './records'
import { member } from './session'

const firstPage = { timeout: 20_000 }
const { memberId: me } = member
const passed = { id: 'pass', name: 'Approved', outcome: 'passed' }
const definitions = [
  { id: 'plan', name: 'Plan', completion: 'any' },
  {
    id: 'review',
    name: 'Review',
    completion: 'all',
    conclusion: {
      options: [passed, { id: 'fail', name: 'Rejected', outcome: 'failed' }],
      comment: 'required',
      overall: 'independent',
    },
  },
  { id: 'build', name: 'Build', completion: 'any', formId: 'effort' },
  { id: 'release', name: 'Release', completion: 'any', milestone: true },
]
const [plan, review, build, release] = ['plan', 'review', 'build', 'release']
type Action = {
  action: string
  attempt: number
  revision: string
  targetNodeId?: string
  reason?: string
}

type Review = { completionTips?: string; conclusion?: undefined }
// A server that takes an action at once and carries it out some readings later.
export async function serveNodes(page: Page, reviewSettings: Review = {}) {
  const { state } = await serveRecord(page)
  Object.assign(state.record, { hasNodeFlow: true })
  let count = 0
  const node = (nodeId = '', status = 'inactive', more = {}) => {
    count += 1
    return {
      nodeId,
      attempt: status === 'inactive' ? 0 : 1,
      state: status,
      confirmedMemberIds: [] as string[],
      assigneeIds: [me],
      submissionRevision: count.toString(16).padStart(64, '0'),
      ...more,
    }
  }
  const mine = { canSubmit: true, returnTargetNodeIds: [plan, review] }
  const vote = (attemptOf = '', memberId = 'liam') => ({
    nodeId: attemptOf,
    attempt: 1,
    state: 'active',
    openedAt: '2026-12-01T09:00:00Z',
    votes: [{ memberId, confirmedAt: '2026-12-02T09:00:00Z' }],
  })
  const server = {
    detail: state,
    nodes: [
      node(plan, 'completed', {
        confirmedMemberIds: ['liam'],
        assigneeIds: ['liam'],
      }),
      node(review, 'active', {
        confirmedMemberIds: ['liam'],
        assigneeIds: ['liam', me],
        canSubmit: true,
        returnTargetNodeIds: [plan],
      }),
      node(build),
      node(release),
    ],
    attempts: [
      { ...vote(plan), closedAt: '2026-12-02T09:00:00Z' },
      vote(review),
    ] as object[],
    sent: [] as { node: string; key: string | undefined; body: Action }[],
    refuse: undefined as { status: number; code: string } | undefined,
    // What the server still has to do, after so many readings.
    next: undefined as { after: number; run: () => void } | undefined,
  }
  const set = (...changed: ReturnType<typeof node>[]) => {
    server.nodes = server.nodes.map(
      (old) => changed.find(({ nodeId }) => nodeId === old.nodeId) ?? old,
    )
  }
  const steps: Record<string, () => void> = {
    review: () => {
      set(
        node(review, 'completed', { confirmedMemberIds: ['liam', me] }),
        node(build, 'active', { ...mine, submitFieldIds: ['effort'] }),
      )
    },
    build: () => {
      set(node(build, 'completed'), node(release, 'active', mine))
    },
    release: () => {
      set(
        node(plan, 'active', { attempt: 2 }),
        ...[review, build, release].map((id) => node(id)),
      )
      server.attempts = [
        {
          ...vote(release),
          votes: [],
          closedAt: '2026-12-03T09:00:00Z',
          returnReason: 'The file is empty',
          returningMemberId: me,
          returnTargetNodeId: plan,
        },
        ...server.attempts,
      ]
    },
  }
  const path = '/open/v1/projects/apollo/records/' + recordId + '/node-flow'
  await page.route(path, async (route) => {
    const { next } = server
    if (next) {
      next.after -= 1
      if (next.after < 0) {
        next.run()
        server.next = undefined
      }
    }
    await route.fulfill({
      json: {
        recordId,
        workflowId: 'story',
        status: 'open',
        state: 'active',
        nodeFlow: {
          startNodeId: plan,
          nodes: definitions.map((node) =>
            node.id === review ? { ...node, ...reviewSettings } : node,
          ),
          edges: [
            { from: plan, to: review },
            { from: review, to: build },
            { from: build, to: release },
          ],
        },
        forms: {
          effort: {
            id: 'effort',
            name: 'Effort',
            fields: [
              {
                id: 'effort',
                key: 'effort',
                name: 'Effort',
                kind: 'number',
                required: true,
              },
            ],
          },
        },
        nodes: server.nodes,
        attempts: server.attempts,
        hasOlderAttempts: false,
      },
    })
  })
  await page.route(
    (url) => url.pathname.startsWith(path + '/nodes/'),
    async (route) => {
      const { pathname } = new URL(route.request().url())
      const id = decodeURIComponent(pathname).slice(
        (path + '/nodes/').length,
        -':act'.length,
      )
      const headers = route.request().headers()
      expect(headers['x-csrf-token']).toBe(member.csrfToken)
      server.sent.push({
        node: id,
        key: headers['idempotency-key'],
        body: route.request().postDataJSON() as Action,
      })
      const { refuse } = server
      server.refuse = undefined
      const run = steps[id]
      if (!refuse && run) server.next = { after: 1, run }
      await route.fulfill(
        refuse
          ? { status: refuse.status, json: { code: refuse.code, message: '' } }
          : {
              status: 202,
              json: { id: 'job', acceptedAt: '2026-12-03T09:00:00Z' },
            },
      )
    },
  )
  return server
}

async function passesNodes(page: Page) {
  const server = await serveNodes(page)
  await page.goto(recordPath, { waitUntil: 'commit' })
  const main = page.getByRole('main')
  const tab = (name: string) => main.getByRole('tab', { name })
  const complete = main.getByRole('button', { name: 'Complete node' })
  await expect(tab('Review')).toHaveAttribute(
    'aria-selected',
    'true',
    firstPage,
  )
  await expect(main).toContainText('1 of 2 confirmed')

  // The last owner decides for all.
  await complete.click()
  let dialog = page.getByRole('dialog', { name: 'Complete Review' })
  const submit = dialog.getByRole('button', { name: 'Submit' })
  await submit.click()
  const own = dialog.getByRole('combobox', { name: 'Your conclusion' })
  await expect(own).toBeFocused()
  await expect(dialog.getByText('Choose one', { exact: true })).toHaveCount(2)
  const approved = page.getByRole('option', { name: 'Approved' })
  await own.click()
  await approved.click()
  await expect(approved).toHaveCount(0)
  await dialog.getByRole('combobox', { name: 'Overall conclusion' }).click()
  await approved.click()
  await dialog.getByRole('textbox', { name: 'Comment' }).fill('Good\nwork')
  await submit.click()
  await expect(dialog).toHaveCount(0)
  // The page follows the item when the server has carried it out.
  await expect(tab('Build')).toHaveAttribute('aria-selected', 'true', firstPage)
  expect(server.sent.at(-1)?.body).toMatchObject({
    action: 'confirm',
    attempt: 1,
    conclusionId: 'pass',
    overallConclusionId: 'pass',
    comment: 'Good work',
  })

  // A refusal keeps the form, and the next try is the same action.
  await complete.click()
  dialog = page.getByRole('dialog', { name: 'Complete Build' })
  await dialog.getByRole('textbox', { name: 'Effort' }).fill('120')
  server.refuse = { status: 503, code: 'unavailable' }
  await dialog.getByRole('button', { name: 'Submit' }).click()
  await expect(dialog.getByRole('alert')).toBeVisible()
  await dialog.getByRole('button', { name: 'Submit' }).click()
  await expect(dialog).toHaveCount(0)
  await expect(tab('Release')).toHaveAttribute(
    'aria-selected',
    'true',
    firstPage,
  )
  const [first, second] = server.sent.slice(-2)
  expect(second).toEqual(first)
  expect(second?.body).toMatchObject({ values: { effort: 120 } })

  const more = main.getByRole('button', { name: 'More node actions' })
  await more.click()
  await page.getByRole('menuitem', { name: 'Send back' }).click()
  dialog = page.getByRole('dialog', { name: 'Send Release back' })
  // The menu is gone, so its button takes the focus.
  await page.keyboard.press('Escape')
  await expect(more).toBeFocused()
  await more.click()
  await page.getByRole('menuitem', { name: 'Send back' }).click()
  await dialog.getByRole('combobox', { name: 'Back to' }).click()
  await page.getByRole('option', { name: 'Plan' }).click()
  await dialog
    .getByRole('textbox', { name: 'Reason' })
    .fill('The file is empty')
  await dialog.getByRole('button', { name: 'Send back' }).click()
  await expect(dialog).toHaveCount(0)
  await expect(main).toContainText(
    'Maya Patel sent it back from Release: The file is empty',
    firstPage,
  )
  expect(server.sent.at(-1)?.body).toMatchObject({
    action: 'return',
    targetNodeId: plan,
  })
}

async function readsNodes(page: Page) {
  await serveNodes(page)
  await page.goto(recordPath, { waitUntil: 'commit' })
  const main = page.getByRole('main')
  await main.getByRole('tab', { name: 'Plan' }).click(firstPage)
  await expect(main).toContainText('Confirmed on')
  await main.getByRole('tab', { name: 'Review' }).click()
  await expect(main).toContainText('1 of 2 confirmed')
  await expect(main.getByRole('button', { name: 'Complete node' })).toHaveCount(
    0,
  )
  await expect(
    main.getByRole('button', { name: 'More node actions' }),
  ).toHaveCount(0)
}

export const nodeFlows = [
  ['an item passes its nodes and goes back', 'editor', passesNodes],
  ['a viewer reads the nodes of an item', 'viewer', readsNodes],
] as const
