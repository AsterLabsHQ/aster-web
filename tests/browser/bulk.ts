import { expect, type Page, type Route } from '@playwright/test'
import type { components } from '../../packages/transport/src/contract'
import { serveList } from './record-list'
import { member } from './session'

type Api = components['schemas']
type Change = Api['RecordBatchLifecycleInput']
const base = '/open/v1/projects/apollo'
const path = base + '/record-batches'
const at = '2026-12-03T09:00:00Z'
const digest = (n: number) => n.toString(16).padStart(64, '0')

function write(route: Route) {
  const request = route.request()
  expect(request.method()).toBe('POST')
  expect(request.headers()['x-csrf-token']).toBe(member.csrfToken)
  return request
}

async function stories(page: Page) {
  const { state } = await serveList(page, 'admin')
  const next = state.rows[66]
  if (!next) throw Error('LIST_SHORT')
  // These stories all have batch rights.
  state.rows = state.rows.slice(14, 66)
  const [first, second] = state.rows
  if (!first || !second) throw Error('LIST_SHORT')
  return { state, first, second, next }
}

export async function serveProgress(page: Page) {
  const rows = await stories(page)
  const { state, next } = rows
  const job: Api['RecordBatch'] = {
    id: '01981f3e-7b52-7d3a-9c43-3f2b6a1d5e91',
    status: 'running',
    action: 'archive',
    totalItems: 51,
    changedItems: 25,
    rejectedItems: 0,
    createdAt: at,
    expiresAt: '2026-12-04T09:00:00Z',
  }
  const one = path + '/' + job.id
  const progress = {
    exists: false,
    lists: 0,
    reads: 0,
    cancels: 0,
    created: [] as Api['RecordBatchInput'][],
    problem: rows.first,
  }
  let news = false
  await page.route(base + '/records:changes', (route) => {
    const question = write(route).postDataJSON() as Api['RecordChangeInput']
    const arrived = question.cursor !== undefined && news
    if (arrived) news = false
    return route.fulfill({
      json: {
        cursor: arrived ? 'new' : 'initial',
        hasMore: false,
        configRevision: 1,
        items: arrived ? [{ id: next.id, revision: next.revision }] : [],
        unavailableIds: [],
      } satisfies Api['RecordChangePage'],
    })
  })
  await page.route(path, (route) => {
    if (route.request().method() === 'GET') {
      progress.lists += 1
      return route.fulfill({ json: { items: progress.exists ? [job] : [] } })
    }
    const request = write(route)
    expect(request.headers()['idempotency-key']).toBeUndefined()
    progress.created.push(request.postDataJSON() as Api['RecordBatchInput'])
    progress.exists = true
    return route.fulfill({
      status: 202,
      json: { ...job, status: 'queued', changedItems: 0 },
    })
  })
  await page.route(one, (route) => {
    progress.reads += 1
    return route.fulfill({ json: job })
  })
  await page.route(one + ':cancel', (route) => {
    expect(write(route).postData()).toBeNull()
    progress.cancels += 1
    job.status = 'canceled'
    return route.fulfill({ json: job })
  })
  await page.route(one + '/rejections', (route) =>
    route.fulfill({
      json: {
        items: [
          {
            id: progress.problem.id,
            code: 'record_archive_blocked',
            message: 'SERVER_ONLY',
          },
        ],
      } satisfies Api['RecordBatchRejectionList'],
    }),
  )
  return {
    ...rows,
    progress,
    addStory: () => {
      state.rows.unshift(next)
      news = true
    },
    complete: () => {
      job.status = 'completed'
      job.changedItems = 50
      job.rejectedItems = 1
      for (const { id } of progress.created[0]?.items ?? [])
        if (id !== progress.problem.id) state.archived.add(id)
    },
  }
}

export async function serveLifecycleBatch(page: Page) {
  const rows = await stories(page)
  const { state, first } = rows
  const deleted = new Set<string>()
  const actions = {
    blocked: false,
    canRecover: true,
    conflicts: [] as string[],
    previews: [] as Change[],
    applies: [] as Change[],
    keys: new Set<string>(),
    saved: [] as Change[],
  }
  const plans = new Map<string, Change>()
  await page.route(base + '/records/batch-lifecycle:preview', (route) => {
    const body = write(route).postDataJSON() as Change
    const { action, items } = body
    expect(body).toEqual({ expectedConfigRevision: 1, action, items })
    expect(items.length).toBeGreaterThan(0)
    expect(items.length).toBeLessThanOrEqual(50)
    actions.previews.push(body)
    const previewHash = digest(actions.previews.length)
    const canApply =
      !actions.blocked && (action !== 'recover' || actions.canRecover)
    if (canApply) plans.set(previewHash, body)
    return route.fulfill({
      json: {
        action,
        configRevision: 1,
        canApply,
        ...(canApply && {
          previewHash,
          executionOrder: items.map(({ id }) => id).reverse(),
        }),
        items: items.map(({ id }) =>
          !actions.canRecover && action === 'recover'
            ? { id, allowed: false, code: 'forbidden', message: 'SERVER_ONLY' }
            : actions.blocked && id === first.id
              ? {
                  id,
                  allowed: false,
                  code: 'record_has_active_children',
                  message: 'SERVER_ONLY',
                }
              : { id, allowed: true, willChange: true },
        ),
      } satisfies Api['RecordBatchLifecyclePreview'],
    })
  })
  await page.route(base + '/records/batch-lifecycle:apply', (route) => {
    const request = write(route)
    const key = request.headers()['idempotency-key']
    if (key === undefined || key.length === 0) throw Error('MISSING_KEY')
    actions.keys.add(key)
    const body = request.postDataJSON() as Change
    const { previewHash, ...reviewed } = body
    expect(reviewed).toEqual(plans.get(previewHash ?? ''))
    actions.applies.push(body)
    const conflict = actions.conflicts.shift()
    if (conflict !== undefined) {
      if (conflict === 'stale_revision') {
        first.title = 'Revised by another member'
        first.revision = digest(19)
      }
      return route.fulfill({
        status: 409,
        json: { code: conflict, message: 'SERVER_ONLY' },
      })
    }
    actions.saved.push(body)
    const { action } = body
    const items = body.items.map(({ id, revision }, index) => {
      const row = state.rows.find((candidate) => candidate.id === id)
      if (!row) throw Error('MISSING_ROW')
      expect(revision).toBe(row.revision)
      row.revision = digest(actions.saved.length * 10 + index)
      if (action === 'archive' || action === 'delete') state.archived.add(id)
      if (action === 'delete') deleted.add(id)
      if (action === 'restore' || action === 'recover')
        state.archived.delete(id)
      if (action === 'recover') deleted.delete(id)
      return { id, revision: row.revision }
    })
    return route.fulfill({
      json: {
        configRevision: 1,
        action,
        items,
      } satisfies Api['RecordBatchLifecycleResult'],
    })
  })
  await page.route(base + '/records/archived*', (route) =>
    route.fulfill({
      json: {
        items: state.rows
          .filter(({ id }) => state.archived.has(id) && !deleted.has(id))
          .map((row) => ({ ...row, archivedAt: at })),
      },
    }),
  )
  await page.route(base + '/record-recycle-bin*', (route) =>
    route.fulfill({
      json: {
        items: state.rows
          .filter(({ id }) => deleted.has(id))
          .map(({ id, title, typeId, revision }) => ({
            id,
            title,
            typeId,
            revision,
            deletedAt: at,
          })),
      } satisfies Api['RecordRecycleBinPage'],
    }),
  )
  return { ...rows, actions, deleted }
}
