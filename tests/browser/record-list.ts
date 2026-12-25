import type { Page } from '@playwright/test'
import { record, recordForm, serveRecord } from './records'
import { modules, projects, relations } from './session'

type Filter = {
  readonly all?: readonly Filter[]
  readonly any?: readonly Filter[]
  readonly fieldId?: string
  readonly operator?: string
  readonly value?: unknown
}
type Question = {
  readonly typeIds: readonly string[]
  readonly search?: string
  readonly filter?: Filter
  readonly fieldSorts?: readonly {
    readonly property?: string
    readonly fieldId?: string
    readonly direction: 'asc' | 'desc'
  }[]
  readonly offset?: number
  readonly limit: number
  readonly includeTotal: boolean
  readonly positionOf?: string
}
type Row = {
  id: string
  displayCode: string
  typeId: string
  title: string
  status: string
  values: Record<string, unknown>
  assigneeIds: string[]
  revision: string
  canEdit: boolean
}

const revision = (count: number) => count.toString(16).padStart(64, '0')
const idOf = (index: number) =>
  '01981f3e-7b52-7d3a-9c42-' + index.toString(16).padStart(12, '0')
const fields = recordForm.fields.map((field) => {
  const { readOnly: _, ...rest } = field
  return rest
})
const listTypes = [
  {
    id: 'story',
    name: 'Story',
    isTask: false,
    fields,
    workflow: record.workflow,
  },
  { id: 'task', name: 'Task', isTask: true, fields: [] },
]

// Row 5 is the item with a page of its own.
export const rowsInAll = 240
const own = 4
function rowsOf(): Row[] {
  return Array.from({ length: rowsInAll }, (_, index) => ({
    id: index === own ? record.id : idOf(index),
    displayCode:
      index === own ? record.displayCode : `STORY-${String(1000 + index)}`,
    typeId: 'story',
    title: index === own ? record.title : `Story number ${String(index + 1)}`,
    status: index % 3 === 0 ? 'doing' : 'open',
    values:
      index === own
        ? record.values
        : {
            area: index % 2 === 0 ? 'web' : 'app',
            effort: index + 0.5,
            ...(index === 1 && { goal: 'First line\nSecond line' }),
          },
    assigneeIds: [],
    revision: revision(1),
    canEdit: index !== 2,
  }))
}

function change(row: Row, body: Partial<Row>) {
  row.title = body.title ?? row.title
  row.status = body.status ?? row.status
  row.values = { ...row.values, ...body.values }
  row.revision = revision(Number.parseInt(row.revision, 16) + 1)
}

function matches(row: Row, filter: Filter): boolean {
  if (filter.all) return filter.all.every((one) => matches(row, one))
  if (filter.any) return filter.any.some((one) => matches(row, one))
  const value = filter.fieldId === undefined ? '' : row.values[filter.fieldId]
  return Array.isArray(filter.value) && filter.value.includes(value)
}

// A server with a long list in the project Apollo. It remembers what the page asks.
export async function serveList(page: Page, role = 'editor') {
  const { state: item } = await serveRecord(page)
  const state = {
    rows: rowsOf(),
    questions: [] as Question[],
    changes: [] as Partial<Row>[],
    // The items of each batch that the server applied.
    batches: [] as Partial<Row>[][],
    // The next answers wait for it.
    hold: undefined as Promise<void> | undefined,
    // Nothing can be read.
    failing: false,
  }
  await page.route('/open/v1/projects/apollo/workspace', (route) =>
    route.fulfill({
      json: {
        project: projects[0],
        role,
        types: listTypes,
        modules,
        relations,
      },
    }),
  )
  await page.route('/open/v1/projects/apollo/records:query', async (route) => {
    const question = route.request().postDataJSON() as Question
    state.questions.push(question)
    await state.hold
    if (state.failing) {
      await route.fulfill({ status: 503 })
      return
    }
    const { search = '', filter, fieldSorts = [], offset = 0 } = question
    const rows = state.rows
      .map((row) =>
        row.id === record.id
          ? {
              ...row,
              title: item.record.title,
              status: item.record.status,
              values: item.record.values,
              revision: item.record.revision,
            }
          : row,
      )
      .filter(
        (row) =>
          question.typeIds.includes(row.typeId) &&
          row.title.toLowerCase().includes(search.toLowerCase()) &&
          (!filter || matches(row, filter)),
      )
    const [sort] = fieldSorts
    if (sort?.property === 'title')
      rows.sort(
        (a, b) =>
          a.title.localeCompare(b.title, 'en', { numeric: true }) *
          (sort.direction === 'asc' ? 1 : -1),
      )
    const position = rows.findIndex(({ id }) => id === question.positionOf)
    await route.fulfill({
      json: {
        configRevision: 1,
        items: rows.slice(offset, offset + question.limit),
        ...(question.includeTotal && { total: rows.length }),
        ...(position >= 0 && { position }),
      },
    })
  })
  await page.route(
    '/open/v1/projects/apollo/records/batch-*',
    async (route) => {
      const { items } = route.request().postDataJSON() as {
        items: Partial<Row>[]
      }
      const found = items.map((body) => ({
        body,
        row: state.rows.find(({ id }) => id === body.id),
      }))
      if (route.request().url().endsWith(':preview')) {
        const checked = found.map(({ body, row }) => {
          const code =
            row?.revision !== body.revision
              ? 'stale_revision'
              : row?.canEdit === true
                ? undefined
                : 'forbidden'
          return { id: body.id, allowed: code === undefined, code }
        })
        const canApply = checked.every(({ allowed }) => allowed)
        await route.fulfill({
          json: {
            configRevision: 1,
            canApply,
            ...(canApply && { previewHash: 'a'.repeat(64) }),
            items: checked,
          },
        })
        return
      }
      state.batches.push(items)
      for (const { body, row } of found) if (row) change(row, body)
      await route.fulfill({
        json: {
          configRevision: 1,
          items: found.map(({ row }) => ({
            id: row?.id,
            revision: row?.revision,
          })),
        },
      })
    },
  )
  await page.route('/open/v1/projects/apollo/records/*', async (route) => {
    const row = state.rows.find(({ id }) => route.request().url().endsWith(id))
    // The item with a page of its own has its own answers.
    if (!row || row.id === record.id) {
      await route.fallback()
      return
    }
    const answer = () => {
      const { canEdit: _, ...rest } = row
      return route.fulfill({ json: { ...record, ...rest } })
    }
    if (route.request().method() === 'GET') {
      await answer()
      return
    }
    const body = route.request().postDataJSON() as Partial<Row>
    state.changes.push(body)
    if (body.revision !== row.revision) {
      await route.fulfill({
        status: 409,
        json: { code: 'stale_revision', message: '' },
      })
      return
    }
    change(row, body)
    await answer()
  })
  await page.route(
    '/open/v1/projects/apollo/records/*/{detail-form,comments,history}*',
    async (route) => {
      const { pathname } = new URL(route.request().url())
      if (pathname.includes(record.id)) await route.fallback()
      else
        await route.fulfill({
          json: pathname.endsWith('detail-form') ? recordForm : { items: [] },
        })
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
