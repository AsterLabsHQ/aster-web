import { HttpError } from '@aster/transport'
import { connectLifecycle } from '@aster/transport/records'
import { afterEach, expect, it, vi } from 'vitest'
import { panoramaRefusal } from '../../apps/web/src/server/panoramas'
import { validAddress, validatePanorama } from '../../apps/web/src/policy'
import type { Access, PanoramaView } from '../../domains/panoramas/src/data/api'
import {
  change,
  initialRole,
  input,
  openAccess,
} from '../../domains/panoramas/src/access/policy'
import {
  mayManage,
  mayRemove,
  projectNames,
} from '../../domains/panoramas/src/context'
import { projects } from '../browser/session'
import { recordId } from '../browser/records'

const view: PanoramaView = {
  name: 'Release',
  visibility: 'shared',
  spaceId: 'design',
  id: 'launch',
  revision: 'a'.repeat(64),
  canDelete: false,
  canEdit: true,
  canManageAccess: false,
  scope: 'fixed',
}
const access: Access = {
  mode: 'restricted',
  grants: [{ memberId: 'absent', role: 'viewer' }],
  groupGrants: [{ groupId: 'retired', role: 'collaborator' }],
  revision: 'b'.repeat(64),
}

it('uses only disclosed sources and the separate permissions of the view', () => {
  expect(projectNames(view, projects)).toEqual([])
  expect(
    projectNames(
      {
        ...view,
        sources: [
          { projectId: 'apollo', typeId: 'task' },
          { projectId: 'apollo', typeId: 'story' },
          { projectId: 'missing', typeId: 'task' },
        ],
      },
      projects,
    ),
  ).toEqual(['Apollo'])
  expect(mayManage(view)).toBe(false)
  expect(mayRemove(view)).toBe(true)
  expect(mayRemove({ ...view, scope: 'condition' })).toBe(false)
  expect(mayRemove({ ...view, canEdit: false })).toBe(false)
  expect(mayManage({ ...view, canManageAccess: true })).toBe(true)
  expect(
    mayManage({ ...view, visibility: 'private', canManageAccess: true }),
  ).toBe(false)
})

it('changes grants explicitly, even when a directory omits a saved entry', () => {
  const original = openAccess(access)
  const added = change(original, 'members', 'maya', initialRole)
  expect(input(added, access)?.grants).toEqual([
    ...access.grants,
    { memberId: 'maya', role: 'viewer' },
  ])
  const promoted = change(added, 'members', 'maya', 'collaborator')
  expect(input({ ...promoted, mode: 'space' }, access)).toEqual({
    ...access,
    mode: 'space',
    grants: [...access.grants, { memberId: 'maya', role: 'collaborator' }],
  })
  expect(
    input(change(original, 'groups', 'retired', undefined), access),
  ).toEqual({ ...access, groupGrants: [] })
  expect(input(original, access)).toEqual(access)
  expect(input(added, { ...access, revision: view.revision })).toBeUndefined()
  const members = Array.from({ length: 200 }, (_, index) => ({
    id: String(index),
    role: 'viewer' as const,
  }))
  expect(input({ ...original, members }, access)).toBeUndefined()
  expect(
    input({ ...original, members, groups: [] }, access)?.grants,
  ).toHaveLength(200)
})

it('keeps a drawer address complete without leaking query state', () => {
  const address = {
    pathname: '/views/launch',
    search: '?project=apollo&record=' + recordId,
    hash: '',
  }
  expect(validAddress(address)).toBe(true)
  expect(validatePanorama({ project: 'apollo', record: recordId })).toEqual({
    project: 'apollo',
    record: recordId,
  })
  for (const search of [
    '?project=apollo',
    '?record=' + recordId,
    '?project=..&record=' + recordId,
    '?project=a&record=x',
    '?cursor=sensitive',
    '?search=private',
  ])
    expect(validAddress({ ...address, search })).toBe(false)
  expect(validAddress({ ...address, pathname: '/views' })).toBe(false)
})

it('separates stale settings and cursors, invalid sources, withheld access and service failures', () => {
  for (const [status, code, expected] of [
    [409, 'stale_panorama_view_revision', 'stale'],
    [409, 'stale_query_cursor', 'cursor'],
    [409, 'panorama_view_source_unavailable', 'source'],
    [409, 'panorama_view_defaults_unavailable', 'defaults'],
    [409, 'panorama_view_not_fixed', 'membership'],
    [400, 'invalid_view_access', 'access'],
    [400, 'invalid_panorama_view_column', 'mapping'],
    [400, 'panorama_view_source_removal_requires_authority', 'authority'],
    [400, 'invalid_panorama_view_membership', 'membership'],
    [403, 'space_admin_required', 'forbidden'],
    [404, 'panorama_view_source_unavailable', 'source'],
    [404, 'record_not_found', 'membership'],
    [500, 'stale_panorama_view_revision', 'failed'],
  ] as const)
    expect(panoramaRefusal(new HttpError(status, code, null))).toBe(expected)
  expect(panoramaRefusal(new Error('TRANSPORT_BODY'))).toBe('invalid')
  expect(panoramaRefusal(new Error())).toBe('failed')
})

afterEach(() => {
  vi.unstubAllGlobals()
})
it('checks project metadata before offering a field or a source filter', async () => {
  const api = connectLifecycle(() => 'csrf')
  const type = {
    id: 'story',
    key: 'story',
    name: 'Story',
    isTask: false,
    visibility: 'project',
    workflows: [],
    publicFilterFieldIds: ['cost'],
  }
  const field = {
    id: 'cost',
    key: 'cost',
    name: 'Cost',
    kind: 'number',
    required: false,
  }
  const response = (fields: readonly unknown[]) =>
    Response.json({
      configRevision: 1,
      types: [{ ...type, fields }],
      relations: [],
    })
  const fetch = vi.fn()
  vi.stubGlobal('fetch', fetch)
  const read = () =>
    api.getProjectRecordSchema('apollo', new AbortController().signal)
  const link = { label: 'More', url: 'https://example.com' }
  const prefix = link.url + '/é文😀'
  const limit =
    prefix + 'a'.repeat(2048 - new TextEncoder().encode(prefix).length)
  const linked = (url: string) => ({ ...field, helpLinks: [{ ...link, url }] })
  fetch.mockResolvedValueOnce(response([linked(' ' + limit + ' ')]))
  expect((await read()).types.at(0)?.fields).toEqual([linked(limit)])
  const formula = { ...field, kind: 'formula' }
  for (const fields of [
    [{ ...formula, required: true }],
    [
      {
        ...formula,
        formula: { resultKind: 'number', expression: { op: 'if' } },
      },
    ],
    [
      {
        ...formula,
        formula: {
          resultKind: 'number',
          expression: {
            op: 'field',
            fieldId: 'hours',
            args: [{ op: 'field', fieldId: 'x' }],
          },
        },
      },
    ],
    [{ ...formula, options: [{ id: 'option', label: 'High' }] }],
    [
      {
        ...formula,
        formula: { resultKind: 'number', expression: { op: 'unknown' } },
      },
    ],
    [{ ...field, helpLinks: [link, { ...link, label: '  More' }] }],
    [linked('https://person@example.com')],
    [linked('https://exam\tple.com')],
    [linked('https://example.com/path with spaces')],
    [linked('https://example.com/path\\to')],
    [linked(limit + 'a')],
    [field, field],
    [{ ...field, kind: 'unrecognized' }],
    [{ ...field, required: 1 }],
    [{ ...field, extra: 0 }],
    [{ ...field, options: [{ id: 'a', label: 2 }] }],
  ]) {
    fetch.mockResolvedValueOnce(response(fields))
    await expect(read()).rejects.toThrow()
  }
  fetch.mockResolvedValueOnce(response([formula]))
  expect((await read()).types.at(0)?.fields).toEqual([formula])
  fetch.mockResolvedValueOnce(response([field]))
  expect((await read()).types.at(0)).toMatchObject({
    fields: [field],
    publicFilterFieldIds: ['cost'],
  })
})
