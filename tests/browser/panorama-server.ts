import { expect, type Page, type Route } from '@playwright/test'
import { record, recordId, serveRecord } from './records'
import { member, noContent, projects } from './session'
import type { components } from '../../packages/transport/src/contract'

type Api = components['schemas']
const viewId = 'launch'
export const path = '/views/' + viewId
export const revision = 'a'.repeat(64)
export const accessRevision = 'b'.repeat(64)
export const binRevision = 'd'.repeat(64)
const views = '/open/v1/panorama-views'
const one = views + '/' + viewId
const space = '/open/v1/spaces/design/'
const bin = space + 'panorama-view-recycle-bin'
export const sources = [
  { projectId: 'apollo', typeId: 'story' },
  { projectId: 'voyager', typeId: 'story' },
]
export const mappings = sources.map((source) => ({
  ...source,
  fieldId: source.projectId === 'apollo' ? 'effort' : 'days',
}))
const column = {
  id: 'cost',
  name: 'Effort',
  mappings,
  operationsKind: 'number' as const,
}

function row(index: number, columnId: string, project = projects.at(0)) {
  const first = index === 0
  return {
    project,
    spaceName: 'Design',
    typeName: 'Story',
    statusName: 'Open',
    displayValues: { [columnId]: '12.50' },
    groupValue: '12.5',
    record: {
      id: first
        ? recordId
        : recordId.slice(0, -5) + String(index).padStart(5, '0'),
      typeId: 'story',
      title: first ? record.title : 'Launch ' + String(index),
      status: 'open',
      revision,
      assigneeIds: [],
      canEdit: true,
      values: { [columnId]: 12.5 },
      createdAt: '2026-12-21T12:00:00Z',
    },
  }
}
function write(route: Route) {
  expect(route.request().headers()['x-csrf-token']).toBe(member.csrfToken)
  return route.request().postDataJSON() as Record<string, unknown>
}
const stale = (route: Route) =>
  route.fulfill({
    status: 409,
    json: { code: 'stale_panorama_view_revision', message: '' },
  })
export async function servePanoramas(
  page: Page,
  editable = true,
  revokeOnSave = false,
) {
  await serveRecord(page)
  const state = {
    view: {
      id: viewId,
      name: 'Delivery',
      visibility: 'shared',
      accessMode: 'space',
      scope: 'fixed',
      spaceId: 'design',
      revision,
      canEdit: editable,
      canManageAccess: editable,
      canDelete: editable,
      sources,
      columns: [column],
    } as Api['PanoramaView'],
    queries: [] as Record<string, unknown>[],
    edits: [] as Record<string, unknown>[],
    creates: [] as Record<string, unknown>[],
    grants: [] as Record<string, unknown>[],
    removed: [] as Record<string, unknown>[],
    deleted: [] as (string | null)[],
    restored: [] as Record<string, unknown>[],
    recycled: false,
    revoked: false,
  }
  if (!editable) {
    delete state.view.sources
    state.view.columns = [
      {
        id: column.id,
        name: column.name,
        operationsKind: column.operationsKind,
      },
    ]
  }
  await page.route(views, async (route) => {
    if (route.request().method() === 'GET') {
      const { sources: _, columns: __, ...summary } = state.view
      await route.fulfill({ json: { items: state.recycled ? [] : [summary] } })
      return
    }
    const body = write(route)
    state.creates.push(body)
    const created = body as Api['PanoramaViewInput']
    state.view = {
      ...state.view,
      name: created.name,
      scope: created.scope ?? 'condition',
      visibility: created.visibility,
      canManageAccess: false,
      sources: created.sources,
      columns:
        created.columns?.map((one) => ({
          ...one,
          operationsKind: 'number' as const,
        })) ?? [],
    }
    delete state.view.accessMode
    await route.fulfill({ status: 201, json: state.view })
  })
  await page.route(one + '*', async (route) => {
    const request = route.request()
    if (state.revoked) return route.fulfill({ status: 503 })
    if (request.method() === 'DELETE') {
      state.deleted.push(new URL(request.url()).searchParams.get('revision'))
      state.recycled = true
      return noContent(route)
    }
    if (request.method() === 'PUT') {
      state.edits.push(write(route))
      state.view = {
        ...state.view,
        name: 'Launch schedule',
        revision: 'e'.repeat(64),
      }
      return stale(route)
    }
    await route.fulfill({ json: state.view })
  })
  for (const { projectId, fieldId } of mappings) {
    const field = {
      id: fieldId,
      name: 'Effort',
      key: fieldId,
      kind: 'number',
      required: false,
    }
    await page.route(
      '/open/v1/projects/' + projectId + '/record-schema',
      (route) =>
        route.fulfill({
          json: {
            configRevision: 1,
            relations: [],
            types: [
              {
                id: 'story',
                key: 'story',
                name: 'Story',
                isTask: false,
                visibility: 'project',
                fields: [field],
                publicFilterFieldIds: [fieldId],
                workflows: [],
              },
            ],
          },
        }),
    )
  }
  await page.route(one + '/records:query', async (route) => {
    const body = write(route)
    state.queries.push(body)
    const columnId = state.view.columns?.at(0)?.id ?? column.id
    const items = state.removed.length
      ? []
      : body.cursor !== undefined
        ? [row(51, columnId, projects.at(1))]
        : editable || body.search !== undefined
          ? [row(0, columnId)]
          : Array.from({ length: 50 }, (_, index) => row(index, columnId))
    await route.fulfill({
      json: {
        items,
        viewRevision: state.view.revision,
        ...(items.length === 50 && { nextCursor: 'next+page' }),
      },
    })
  })
  await page.route(one + '/records', async (route) => {
    expect(route.request().method()).toBe('PATCH')
    state.removed.push(write(route))
    state.view = { ...state.view, revision: '2'.repeat(64) }
    await route.fulfill({ json: state.view })
  })
  await page.route(space + 'members', (route) =>
    route.fulfill({
      json: {
        items: [
          {
            id: 'liam',
            name: 'Liam Chen',
            kind: 'human',
            role: 'member',
            disabled: false,
          },
        ],
      },
    }),
  )
  await page.route(space + 'permission-groups', (route) =>
    route.fulfill({
      json: {
        items: [{ id: 'qa', name: 'Reviewers', active: true, revision: 1 }],
      },
    }),
  )
  await page.route(one + '/access', async (route) => {
    if (state.revoked) return route.fulfill({ status: 503 })
    const policy = {
      mode: 'space',
      grants: [],
      groupGrants: [],
      revision: accessRevision,
    }
    if (route.request().method() === 'PUT') {
      const body = write(route)
      state.grants.push(body)
      if (revokeOnSave) {
        state.revoked = true
        return route.fulfill({
          status: 403,
          json: { code: 'space_admin_required', message: '' },
        })
      }
      state.view = { ...state.view, accessMode: 'restricted' }
      return route.fulfill({ json: { ...body, revision: 'f'.repeat(64) } })
    }
    await route.fulfill({ json: policy })
  })
  for (const part of ['projects', 'spaces'])
    await page.route('/open/v1/' + part + '/recycle-bin*', (route) =>
      route.fulfill({ json: { items: [] } }),
    )
  await page.route(bin + '*', (route) =>
    route.fulfill({
      json: {
        items: state.recycled
          ? [
              {
                id: viewId,
                name: state.view.name,
                visibility: 'shared',
                revision: binRevision,
                deletedAt: '2026-12-25T10:00:00Z',
              },
            ]
          : [],
      },
    }),
  )
  await page.route(bin + '/' + viewId + ':restore', async (route) => {
    state.restored.push(write(route))
    state.recycled = false
    await route.fulfill({ json: state.view })
  })
  return state
}
