import { expect, type Page, type Route } from '@playwright/test'
import type { components } from '../../packages/transport/src/contract'
import { record, recordForm, serveRecord } from './records'
import { member, modules, projects, relations } from './session'

type Api = components['schemas']
type Row = Omit<Api['WorkItemQuerySnapshot'], 'canEdit'> & {
  hasNewWorkflowVersion: boolean
}
type Change = Api['UpdateRecord']
type BatchItem = Api['RecordBatchUpdateItem'] & Pick<Change, 'status'>
type Batch = {
  items: BatchItem[]
  expectedConfigRevision: number
  previewHash?: string
}

const revision = (count: number) => count.toString(16).padStart(64, '0')
const idOf = (index: number) =>
  '01981f3e-7b52-7d3a-9c42-' + index.toString(16).padStart(12, '0')
const fields = recordForm.fields.map((field) => {
  const { readOnly: _, ...rest } = field
  return rest
})
const workflow = {
  ...record.workflow,
  statuses: record.workflow.statuses.map((status) => ({
    ...status,
    color: status.id === 'doing' ? ('purple' as const) : ('teal' as const),
  })),
}
const listTypes = [
  { id: 'story', key: 'story', name: 'Story', isTask: false, fields, workflow },
  { id: 'task', key: 'task', name: 'Task', isTask: true, fields: [], workflow },
]
const configRevision = 1
const base = '/open/v1/projects/apollo/records'
const at = '2026-12-03T09:00:00Z'

// Row 5 is the item with a page of its own. Row 6 kept its original workflow.
export const rowsInAll = 240
const own = 4
function rowsOf(): Row[] {
  const rows = Array.from({ length: rowsInAll }, (_, index): Row => ({
    id: index === own ? record.id : idOf(index),
    displayCode:
      index === own ? record.displayCode : `STORY-${String(1000 + index)}`,
    typeId: 'story',
    title: index === own ? record.title : `Story number ${String(index + 1)}`,
    status: index % 3 === 0 ? 'doing' : 'open',
    hasNewWorkflowVersion: index === 5,
    createdAt: new Date(Date.parse(at) - index * 1000).toISOString(),
    childCount: 0,
    values:
      index === own
        ? structuredClone(record.values)
        : {
            area: index % 2 === 0 ? 'web' : 'app',
            effort: index + 0.5,
            ...(index === 1 && { goal: 'First line\nSecond line' }),
          },
    assigneeIds: [],
    revision: revision(1),
    ...(index === 7 && { freeze: { at } }),
    ...(index === 8 && { termination: { at } }),
  }))
  const task = {
    id: idOf(rowsInAll),
    displayCode: 'TASK-1',
    typeId: 'task',
    title: 'Prepare the brief',
    status: 'doing',
    hasNewWorkflowVersion: false,
    createdAt: at,
    childCount: 0,
    values: {},
    assigneeIds: ['liam'],
    revision: revision(1),
    schedule: {
      startDate: '2026-12-15',
      dueDate: '2026-12-17',
      estimateMinutes: 90,
    },
    sprintId: idOf(rowsInAll + 2),
  }
  rows.push(task, {
    ...task,
    id: idOf(rowsInAll + 1),
    displayCode: 'TASK-2',
    title: 'Share the brief',
    schedule: { dueDate: '2026-12-18' },
  })
  return rows
}

function statusOf(row: Row) {
  const status = workflow.statuses.find(({ id }) => id === row.status)
  if (!status) throw Error('LIST_UNKNOWN_STATUS')
  if (row.hasNewWorkflowVersion && row.status === 'open')
    return { ...status, name: 'Waiting for design' }
  return status
}

function matches(row: Row, filter: Api['RecordQueryFilter']): boolean {
  if (filter.all) return filter.all.every((one) => matches(row, one))
  if (filter.any) return filter.any.some((one) => matches(row, one))
  const { property, operator, value: operand } = filter
  if (property === 'start_date' || property === 'due_date') {
    const day =
      property === 'start_date'
        ? row.schedule?.startDate
        : row.schedule?.dueDate
    if (day === undefined) return false
    if (typeof operand === 'string') {
      if (operator === 'lte') return day <= operand
      if (operator === 'gte') return day >= operand
    }
    if (
      operator === 'within' &&
      typeof operand === 'object' &&
      !Array.isArray(operand)
    )
      return operand.startDate <= day && day <= operand.endDate
    throw Error('LIST_UNEXPECTED_DATE')
  }
  const value =
    property === 'status'
      ? row.status
      : filter.fieldId === undefined
        ? undefined
        : row.values[filter.fieldId]
  if (operator !== 'any_of' || !Array.isArray(operand))
    throw Error('LIST_UNEXPECTED_FILTER')
  const options: readonly unknown[] = operand
  return options.includes(value)
}

function idsOf(route: Route, limit: number) {
  const request = route.request()
  expect(request.method()).toBe('POST')
  expect(request.headers()['x-csrf-token']).toBe(member.csrfToken)
  const body = request.postDataJSON() as Api['RecordCapabilitiesInput']
  const { recordIds } = body
  expect(body).toEqual({ recordIds })
  expect(recordIds.length).toBeGreaterThan(0)
  expect(recordIds.length).toBeLessThanOrEqual(limit)
  expect(new Set(recordIds).size).toBe(recordIds.length)
  return recordIds
}

// A server with a long list in the project Apollo. It remembers what the page asks.
export async function serveList(page: Page, role = 'editor') {
  const { state: item } = await serveRecord(page)
  const state = {
    rows: rowsOf(),
    views: new Map<string, Api['ProjectViewSettings']>(),
    defaultViewId: undefined as string | undefined,
    detailUnavailable: false,
    fixedMembers: new Map<string, ReadonlySet<string>>(),
    questions: [] as Api['RecordQueryInput'][],
    capabilities: [] as string[][],
    targets: [] as string[][],
    changes: [] as Change[],
    // Rights can go away after a window has been read.
    blocked: new Set([idOf(2)]),
    beforeSave: undefined as (() => void) | undefined,
    previews: [] as BatchItem[][],
    batches: [] as BatchItem[][],
    hold: undefined as Promise<void> | undefined,
    failing: false,
  }
  const byId = new Map(state.rows.map((row) => [row.id, row]))
  function archived(id: string) {
    return id === record.id && item.record.archivedAt !== undefined
  }
  // Make the other person's change after the client has chosen its revision.
  function changeBehind() {
    state.beforeSave?.()
    state.beforeSave = undefined
  }
  function rights(id: string): Api['RecordCapabilityItem'] {
    const row = byId.get(id)
    const none = { id, actions: [], writableFieldIds: [] }
    if (!row || archived(id)) return { ...none, code: 'record_not_found' }
    if (
      role === 'viewer' ||
      state.blocked.has(id) ||
      row.freeze ||
      row.termination
    )
      return none
    // A transition does not require permission to edit fields.
    if (id === idOf(3))
      return { ...none, actions: ['transition', 'batchUpdate'] }
    const writable = row.typeId === 'story' ? fields : []
    return {
      id,
      actions:
        id === idOf(12)
          ? ['update', 'transition']
          : ['update', 'transition', 'batchUpdate'],
      writableFieldIds: writable
        .filter(
          (field) =>
            field.kind !== 'formula' &&
            !(id === idOf(1) && field.id === 'effort'),
        )
        .map((field) => field.id),
    }
  }
  function moves(id: string): Api['RecordTransitionTargetItem'] {
    const row = byId.get(id)
    if (!row || archived(id))
      return { id, batchAllowed: false, targets: [], code: 'record_not_found' }
    const { actions } = rights(id)
    return {
      id,
      status: row.status,
      batchAllowed: actions.includes('batchUpdate'),
      targets: workflow.transitions
        .filter(({ from }) => from === row.status)
        .map(({ to }) => ({
          status: to,
          // A condition in the pinned workflow blocks this otherwise valid edge.
          allowed: actions.includes('transition') && id !== idOf(5),
          ...(id === record.id &&
            to === 'closed' && { hasForm: true, requiresForm: true }),
        })),
    }
  }
  function snapshot(row: Row): Api['WorkItemQuerySnapshot'] {
    const { name, category, color } = statusOf(row)
    return {
      ...row,
      canEdit: rights(row.id).actions.includes('update'),
      statusName: name,
      statusCategory: category,
      statusColor: color,
    }
  }
  await page.route('/open/v1/projects/apollo/workspace', (route) =>
    route.fulfill({
      json: {
        project: projects[0],
        configRevision,
        role,
        types: listTypes,
        modules: modules.map((entry) =>
          entry.id === 'story' && state.defaultViewId !== undefined
            ? { ...entry, defaultViewId: state.defaultViewId }
            : entry,
        ),
        relations,
      },
    }),
  )
  await page.route(base + ':query', async (route) => {
    const question = route.request().postDataJSON() as Api['RecordQueryInput']
    state.questions.push(question)
    await state.hold
    if (state.failing) {
      await route.fulfill({ status: 503, json: { code: 'busy', message: '' } })
      return
    }
    const {
      search = '',
      filter,
      offset = 0,
      viewId,
      quickFilterIds = [],
    } = question
    const view = viewId === undefined ? undefined : state.views.get(viewId)
    if (viewId !== undefined && view?.canQuery !== true) {
      await route.fulfill({
        status: view ? 403 : 404,
        json: { code: view ? 'forbidden' : 'view_not_found', message: '' },
      })
      return
    }
    const active =
      view?.quickFilters?.filter(({ id }) => quickFilterIds.includes(id)) ?? []
    if (active.length !== quickFilterIds.length) {
      await route.fulfill({
        status: 400,
        json: { code: 'view_quick_filter_not_found', message: '' },
      })
      return
    }
    const shared = byId.get(record.id)
    if (shared) {
      const { title, status, values, revision } = item.record
      Object.assign(shared, { title, status, values, revision })
    }
    const rows = state.rows.filter(
      (row) =>
        !archived(row.id) &&
        question.typeIds?.includes(row.typeId) === true &&
        row.title.toLowerCase().includes(search.toLowerCase()) &&
        (!view ||
          ((view.typeId === undefined || view.typeId === row.typeId) &&
            row.title
              .toLowerCase()
              .includes(view.search?.toLowerCase() ?? '') &&
            (view.statusId === undefined || view.statusId === row.status) &&
            (!view.filter || matches(row, view.filter)))) &&
        (view?.scope !== 'fixed' ||
          state.fixedMembers.get(view.id)?.has(row.id) === true) &&
        active.every((quick) => matches(row, quick.filter)) &&
        (!filter || matches(row, filter)),
    )
    const [sort] =
      question.fieldSorts ??
      (question.sort === undefined ? view?.fieldSorts : undefined) ??
      []
    const titleOrder =
      question.sort === 'title_asc' || question.sort === 'title_desc'
        ? question.sort
        : sort?.property === 'title'
          ? 'title_' + sort.direction
          : view && !sort && question.sort === undefined
            ? view.descending
              ? 'title_desc'
              : 'title_asc'
            : undefined
    if (titleOrder !== undefined)
      rows.sort(
        (a, b) =>
          a.title.toLowerCase().localeCompare(b.title.toLowerCase(), 'en') *
          (titleOrder === 'title_asc' ? 1 : -1),
      )
    const position = rows.findIndex(({ id }) => id === question.positionOf)
    await route.fulfill({
      json: {
        configRevision,
        items: rows.slice(offset, offset + question.limit).map(snapshot),
        ...(question.includeTotal && { total: rows.length }),
        ...(position >= 0 && { position }),
      } satisfies Api['RecordQueryPage'],
    })
  })
  await page.route(base + ':capabilities', (route) => {
    const ids = idsOf(route, 100)
    state.capabilities.push(ids)
    return route.fulfill({
      json: {
        configRevision,
        items: ids.map(rights),
      } satisfies Api['RecordCapabilities'],
    })
  })
  await page.route(base + '/batch-transition:targets', (route) => {
    const ids = idsOf(route, 50)
    state.targets.push(ids)
    return route.fulfill({
      json: {
        configRevision,
        items: ids.map(moves),
      } satisfies Api['RecordTransitionTargets'],
    })
  })
  function refusal(id: string, body: Change, batch: boolean) {
    const row = byId.get(id)
    if (!row) return 'record_not_found'
    const { actions, writableFieldIds } = rights(id)
    if (batch && !actions.includes('batchUpdate')) return 'forbidden'
    if (body.status !== undefined) {
      const target = moves(id).targets.find((one) => one.status === body.status)
      if (target?.allowed !== true) return 'forbidden'
      if (target.requiresForm === true) return 'transition_required_field'
    }
    if (
      !actions.includes('update') &&
      (body.status === undefined ||
        body.title !== undefined ||
        body.values !== undefined ||
        body.assigneeIds !== undefined ||
        body.schedule !== undefined)
    )
      return 'forbidden'
    if (
      Object.keys(body.values ?? {}).some(
        (key) => !writableFieldIds.includes(key),
      )
    )
      return 'field_write_forbidden'
    if (row.revision !== body.revision) return 'stale_revision'
    return
  }
  let sequence = 1
  function change(row: Row, body: Change) {
    row.title = body.title ?? row.title
    row.status = body.status ?? row.status
    for (const [key, value] of Object.entries(body.values ?? {}))
      if (value === null) Reflect.deleteProperty(row.values, key)
      else row.values[key] = value
    if (body.assigneeIds) row.assigneeIds = body.assigneeIds
    if (body.schedule) {
      if (Object.keys(body.schedule).length === 0) delete row.schedule
      else row.schedule = body.schedule
    }
    sequence += 1
    row.revision = revision(sequence)
    if (row.id === record.id) {
      const { title, status, values, revision } = row
      Object.assign(item.record, { title, status, values, revision })
    }
    return { id: row.id, revision: row.revision }
  }
  const confirmed = new Map<string, Batch>()
  await page.route(
    base + '/batch-{update,transition}:{preview,apply}',
    async (route) => {
      const request = route.request()
      const { previewHash, ...batch } = request.postDataJSON() as Batch
      changeBehind()
      const { items } = batch
      const moving = request.url().includes('batch-transition:')
      expect(batch).toEqual({ expectedConfigRevision: configRevision, items })
      expect(items.length).toBeGreaterThan(0)
      expect(items.length).toBeLessThanOrEqual(moving ? 50 : 500)
      expect(new Set(items.map(({ id }) => id)).size).toBe(items.length)
      const checked = items.map((body) => {
        expect(body.status !== undefined).toBe(moving)
        if (moving)
          expect(body).toEqual({
            id: body.id,
            revision: body.revision,
            status: body.status,
          })
        const code = refusal(body.id, body, true)
        return {
          id: body.id,
          allowed: code === undefined,
          ...(code !== undefined && { code }),
        }
      })
      const canApply = checked.every(({ allowed }) => allowed)
      if (request.url().endsWith(':preview')) {
        expect(previewHash).toBeUndefined()
        state.previews.push(items)
        const hash = revision(state.previews.length)
        if (canApply) confirmed.set(hash, batch)
        await route.fulfill({
          json: {
            configRevision,
            canApply,
            ...(canApply && { previewHash: hash }),
            items: checked,
          } satisfies Api['RecordBatchUpdatePreview'],
        })
        return
      }
      expect(request.headers()['idempotency-key']).toBeTruthy()
      if (
        previewHash === undefined ||
        !canApply ||
        !confirmed.has(previewHash)
      ) {
        await route.fulfill({
          status: 409,
          json: { code: 'invalid_record_batch_preview', message: '' },
        })
        return
      }
      expect(batch).toEqual(confirmed.get(previewHash))
      state.batches.push(items)
      await route.fulfill({
        json: {
          configRevision,
          items: items.map((body) => {
            const row = byId.get(body.id)
            if (!row) throw Error('LIST_MISSING_RECORD')
            return change(row, body)
          }),
        } satisfies Api['WorkItemBatchResult'],
      })
    },
  )
  await page.route(base + '/*', async (route) => {
    const request = route.request()
    const row = state.rows.find(({ id }) => request.url().endsWith(id))
    // The item with a page of its own has its own answers.
    if (!row || row.id === record.id) {
      await route.fallback()
      return
    }
    const read = request.method() === 'GET'
    if (!read) {
      const body = request.postDataJSON() as Change
      state.changes.push(body)
      changeBehind()
      const code = refusal(row.id, body, false)
      if (code !== undefined) {
        await route.fulfill({
          status: code === 'stale_revision' ? 409 : 403,
          json: { code, message: '' },
        })
        return
      }
      change(row, body)
    }
    const { createdAt: _, sprintId, ...rest } = row
    await route.fulfill({
      json: {
        ...rest,
        ...(read && sprintId !== undefined && { sprintId }),
        workflow: {
          ...record.workflow,
          statuses: record.workflow.statuses.map((status) =>
            status.id === row.status
              ? { ...status, name: statusOf(row).name }
              : status,
          ),
        },
        flowTransitions: record.workflow.transitions,
      },
    })
  })
  await page.route(
    base + '/*/{detail-form,comments,history}*',
    async (route) => {
      const { pathname } = new URL(route.request().url())
      if (pathname.includes(record.id)) await route.fallback()
      else if (!pathname.endsWith('detail-form'))
        await route.fulfill({ json: { items: [] } })
      else {
        const row = state.rows.find(({ id }) => pathname.includes(id))
        if (!row) throw Error('LIST_MISSING_RECORD')
        const { writableFieldIds } = rights(row.id)
        const form = {
          ...recordForm,
          typeId: row.typeId,
          recordRevision: row.revision,
          fields:
            row.typeId === 'task'
              ? []
              : recordForm.fields.map((field) => ({
                  ...field,
                  readOnly: !writableFieldIds.includes(field.id),
                })),
        }
        await route.fulfill({ json: form })
      }
    },
  )
  return {
    state,
    item,
    // The next answers wait until the test lets them go.
    holdAnswers: () => {
      const release: (() => void)[] = []
      state.hold = new Promise((resolve) => release.push(resolve))
      return () => {
        state.hold = undefined
        release[0]?.()
      }
    },
  }
}
