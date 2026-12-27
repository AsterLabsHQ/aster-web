import type { Page } from '@playwright/test'
import { record, recordId, serveRecord } from './records'
import { member, projects } from './session'

function story(
  projectId: string,
  number: number,
  title: string,
  dueDate?: string,
) {
  const project = projects.find(({ id }) => id === projectId)
  if (!project) throw Error('Missing project')
  const when = dueDate === undefined ? {} : { dueDate }
  return {
    project,
    record: {
      id: recordId.slice(0, -4) + String(number).padStart(4, '0'),
      displayCode: 'STORY-' + String(number),
      title,
      typeId: record.typeId,
      status: 'open',
      assigneeIds: [member.memberId],
      values: {},
      hasNewWorkflowVersion: false,
      revision: record.revision,
    },
    typeName: 'Story',
    ...when,
    reasons: [{ kind: 'assignee', handlingState: 'in_progress', ...when }],
  }
}

const sheet = story('apollo', 42, record.title, '2026-12-22')
const plan = {
  ...sheet,
  record: { ...sheet.record, id: recordId, status: 'doing' },
  statusName: 'In progress',
  statusCategory: 'in_progress',
  statusColor: 'purple',
}
const captions = story('trailer.v2', 43, 'Check the captions', '2026-12-23')
const node = (
  nodeId: string,
  nodeName: string,
  dueDate: string,
  handlingState = 'waiting_for_me',
) => ({
  kind: 'node',
  nodeId,
  nodeName,
  dueDate,
  handlingState,
})
const rest = [
  {
    ...captions,
    record: { ...captions.record, assigneeIds: [], hasNodeFlow: true },
    reasons: [
      node('design', 'Design review', '2026-12-24'),
      node('facts', 'Fact check', '2026-12-23', 'waiting_for_others'),
      node('copy', 'Copy review', '2026-12-26'),
    ],
  },
  story('voyager', 44, 'Draft the invitation', '2026-12-24'),
  story('apollo', 45, 'Send invitations', '2026-12-26'),
  story('trailer.v2', 46, 'Publish the trailer', '2026-12-27'),
  story('apollo', 47, 'Collect the assets'),
]

export const workItems = [plan, ...rest] as const
// Every date here has one item, even the one with three nodes.
export const dueDates = workItems.map(({ dueDate }) =>
  dueDate === undefined ? { count: 1 } : { dueDate, count: 1 },
)

const states = {
  waitingForMe: 'waiting_for_me',
  inProgress: 'in_progress',
  waitingForOthers: 'waiting_for_others',
  pendingExecution: 'pending_execution',
  frozen: 'frozen',
}
type Work = Pick<(typeof workItems)[number], 'reasons'>
const inState = (
  { reasons }: { readonly reasons: readonly object[] },
  state: string,
) =>
  reasons.some((one) => 'handlingState' in one && one.handlingState === state)
export const summaryOf = (all: readonly Work[]) =>
  Object.fromEntries(
    Object.entries(states).map(([name, state]) => [
      name,
      all.filter((one) => inState(one, state)).length,
    ]),
  )

export async function serveMyWork(
  page: Page,
  existing?: Awaited<ReturnType<typeof serveRecord>>['state'],
) {
  const detail = existing ?? (await serveRecord(page)).state
  detail.record.status = plan.record.status
  detail.record.assigneeIds = plan.record.assigneeIds
  const state = {
    asked: [] as Record<string, string>[],
    down: false,
    empty: false,
    hold: undefined as Promise<void> | undefined,
  }
  await page.route('/open/v1/my-work*', async (route) => {
    const params = new URL(route.request().url()).searchParams
    state.asked.push(Object.fromEntries(params))
    await state.hold
    if (state.down) {
      await route.fulfill({ status: 503, json: { code: 'busy', message: '' } })
      return
    }
    if (state.empty) {
      await route.fulfill({ json: { items: [], summary: summaryOf([]) } })
      return
    }
    const byDate = params.get('sort') === 'dueDate'
    const include = params.get('includeCompleted') === 'true'
    const cursor = params.get('cursor')
    const next = [byDate ? 'date' : 'project', String(include), 'next'].join(
      '+',
    )
    if (cursor !== null && cursor !== next) {
      await route.fulfill({
        status: 400,
        json: { code: 'invalid_cursor', message: '' },
      })
      return
    }
    // The drawer and the list see the same changes to the first item.
    const done = detail.record.status === 'closed'
    const closed = {
      ...plan,
      record: {
        ...plan.record,
        status: 'closed',
        revision: detail.record.revision,
      },
      statusName: 'Closed',
      statusCategory: 'done',
      statusColor: 'green',
    }
    const every = done ? (include ? [closed, ...rest] : rest) : workItems
    const asked = params.getAll('handlingStates')
    const all = every.filter(
      (one) => !asked.length || asked.some((state) => inState(one, state)),
    )
    const ordered = byDate
      ? all
      : ['trailer.v2', 'apollo', 'voyager'].flatMap((id) =>
          all.filter(({ project }) => project.id === id),
        )
    // Page one ends inside a group in either order.
    await route.fulfill({
      json:
        cursor === null
          ? {
              items: ordered.slice(0, 3),
              ...(ordered.length > 3 && { nextCursor: next }),
              ...(byDate && {
                dueDates: all.map(({ dueDate }) =>
                  dueDate === undefined ? { count: 1 } : { dueDate, count: 1 },
                ),
              }),
              summary: summaryOf(every),
            }
          : { items: ordered.slice(3) },
    })
  })
  return state
}
