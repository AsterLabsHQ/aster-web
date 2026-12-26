import { expect, type Page, type Route } from '@playwright/test'
import type { components } from '../../packages/transport/src/contract'
import { serveList } from './record-list'
import { member, noContent } from './session'

type Api = components['schemas']
type View = Api['ProjectViewSettings']
type Fields = Api['SavedViewWritableFields']
const path = '/open/v1/projects/apollo/views'
const version = (value: number) => value.toString(16).padStart(64, '0')

function metadata(
  id: string,
  fields: Fields,
  revision: number,
  admin: boolean,
): View {
  const shared = fields.visibility === 'shared'
  const owner = admin || !shared
  return {
    ...fields,
    id,
    revision: version(revision),
    descending: fields.descending ?? false,
    canQuery: true,
    canManageAccess: shared && admin,
    canEdit: owner,
    canDelete: owner,
    canReplaceCriteria: owner,
    ...(owner && { lifecycleRevision: version(100 + revision) }),
    ...(shared && { criteriaAudience: 'view_readers', accessMode: 'project' }),
  }
}

const rejected = (route: Route, status: number, code: string) =>
  route.fulfill({ status, json: { code, message: '' } })

function checkWrite(route: Route, method: string) {
  const request = route.request()
  expect(request.method()).toBe(method)
  expect(request.headers()['x-csrf-token']).toBe(member.csrfToken)
  expect(request.headers()['idempotency-key']).toBeUndefined()
}

export async function serveViews(page: Page, role = 'admin') {
  const { state } = await serveList(page, role)
  const { views } = state
  const creates: Api['SavedViewInput'][] = []
  const edits: Api['ProjectViewEditInput'][] = []
  const deleted: string[] = []
  const reads: string[] = []
  let revision = 0
  const admin = role === 'admin'
  function store(id: string, fields: Fields) {
    const view = metadata(id, fields, ++revision, admin)
    views.set(id, view)
    return view
  }
  const base = {
    typeId: 'story',
    mode: 'list',
    visibility: 'shared',
    fieldSorts: [{ property: 'created_at', direction: 'desc' }],
  } satisfies Omit<Fields, 'name'>
  store('mine', { ...base, name: 'My list', visibility: 'private' })
  const initial = store('doing', {
    ...base,
    name: 'In progress',
    filter: { property: 'status', operator: 'any_of', value: ['doing'] },
    quickFilters: [
      {
        id: 'app',
        name: 'App only',
        filter: { fieldId: 'area', operator: 'any_of', value: ['app'] },
      },
    ],
  })
  store('tasks', {
    ...base,
    typeId: 'task',
    name: 'Task planning',
    schedule: { layout: 'gantt', showTasks: false, showDependencies: false },
  })
  function competingSave() {
    store('doing', { ...base, name: 'Latest plan', search: 'number 2' })
  }
  await page.route(path, (route) => {
    if (route.request().method() === 'GET') {
      reads.push('list')
      return route.fulfill({ json: { items: [...views.values()] } })
    }
    checkWrite(route, 'POST')
    const input = route.request().postDataJSON() as Api['SavedViewInput']
    creates.push(input)
    if (input.visibility === 'shared' && !admin)
      return rejected(route, 403, 'forbidden')
    const view = store('new-' + String(creates.length), input)
    return route.fulfill({
      status: 201,
      headers: { location: path + '/' + view.id },
      json: view,
    })
  })
  await page.route(
    (url) => url.pathname.startsWith(path + '/'),
    (route) => {
      const request = route.request()
      const url = new URL(request.url())
      const id = url.pathname.slice(path.length + 1)
      const view = views.get(id)
      if (!view) return rejected(route, 404, 'view_not_found')
      if (request.method() === 'GET') {
        reads.push(id)
        if (state.detailUnavailable) return rejected(route, 503, 'busy')
        return route.fulfill({ json: view })
      }
      if (request.method() === 'DELETE') {
        checkWrite(route, 'DELETE')
        if (!view.canDelete) return rejected(route, 403, 'forbidden')
        if (url.searchParams.get('revision') !== view.lifecycleRevision)
          return rejected(route, 409, 'stale_view_revision')
        if (id === state.defaultViewId)
          return rejected(route, 400, 'invalid_argument')
        deleted.push(id)
        views.delete(id)
        return noContent(route)
      }
      checkWrite(route, 'PUT')
      const input = request.postDataJSON() as Api['ProjectViewEditInput']
      edits.push(input)
      const { revision: expected, replaceCriteria, ...fields } = input
      if (
        !view.canEdit ||
        (replaceCriteria === true && !view.canReplaceCriteria)
      )
        return rejected(route, 403, 'forbidden')
      if (expected !== view.revision)
        return rejected(route, 409, 'stale_view_revision')
      expect(fields.visibility).toBe(view.visibility)
      const { search, filter, fieldSorts, descending, quickFilters, board } =
        view
      const keep =
        replaceCriteria === true
          ? {}
          : {
              ...(search !== undefined && { search }),
              ...(filter && { filter }),
              ...(fieldSorts && { fieldSorts }),
              descending,
              ...(quickFilters && { quickFilters }),
            }
      const boardOnly = fields.mode === 'board' && { board }
      return route.fulfill({
        json: store(id, {
          ...keep,
          ...(board && boardOnly),
          ...fields,
        }),
      })
    },
  )
  return { state, initial, edits, creates, deleted, reads, competingSave }
}
