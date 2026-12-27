import { expect, type Locator, type Page, type Route } from '@playwright/test'
import type { components } from '../../packages/transport/src/contract'
import { serveDefinition, start } from './project-definitions'
import { serveList } from './record-list'
import {
  record,
  recordForm,
  recordId,
  recordPath,
  serveRecord,
} from './records'
import { member, noContent } from './session'

type Api = components['schemas']
const project = '/open/v1/projects/apollo'
const path = project + '/records/' + recordId
const bin = project + '/record-recycle-bin'
const at = '2026-12-25T12:00:00Z'
const firstPage = { timeout: 20_000 }
const button = (scope: Page | Locator, name: string) =>
  scope.getByRole('button', { name, exact: true })
const main = (page: Page) => page.getByRole('main')
const toast = (page: Page) =>
  page.getByRole('region', { name: 'Notifications' })
const missing = {
  status: 404,
  json: { code: 'record_not_found', message: 'Item not found' },
}

async function choose(
  page: Page,
  name: string,
  scope: Page | Locator = main(page),
) {
  await button(scope, 'More').click()
  await page.getByRole('menuitem', { name, exact: true }).click()
}

function checkWrite(route: Route, method: string) {
  const request = route.request()
  expect(request.method()).toBe(method)
  expect(request.headers()['x-csrf-token']).toBe(member.csrfToken)
  return request
}

const reasons = [
  { id: 'duplicate', name: 'Duplicate', disabled: false },
  { id: 'retired', name: 'Retired reason', disabled: true },
  { id: 'cancelled', name: 'No longer needed', disabled: false },
]

// One live revision at a time. The DELETE response carries no tombstone or permission.
async function serveLifecycle(page: Page, mode: 'page' | 'drawer' | 'viewer') {
  const list = mode === 'drawer' ? await serveList(page, 'admin') : undefined
  const rows = list?.state.rows
  const source = list?.item ?? (await serveRecord(page)).state
  const item: typeof source.record & {
    termination?: Api['RecordTermination']
    freeze?: Api['RecordFreeze']
  } = source.record
  const state = {
    followed: false,
    refuseFollow: false,
    following: [] as string[],
    changes: [] as string[],
    deleted: false,
    archiveReads: 0,
    capabilityReads: 0,
    refuseRestore: false,
    recoverable: true,
    binQueries: [] as string[],
    restoreRevisions: [] as string[],
    item,
  }
  const actor = {
    id: member.memberId,
    name: member.name,
    kind: 'member' as const,
  }
  const history: Api['RecordHistoryEntry'][] = []
  let revision = 1
  function advance() {
    revision += 1
    item.revision = revision.toString(16).padStart(64, '0')
  }
  function event(type: string, data: Record<string, unknown>) {
    advance()
    history.unshift({
      id: 'event-' + String(revision),
      type: 'work_item.' + type,
      occurredAt: at,
      actor,
      data,
    })
  }
  function rights() {
    if (mode === 'viewer') return []
    if (item.archivedAt !== undefined)
      return state.refuseRestore ? [] : ['delete', 'unarchive']
    return [
      'delete',
      'archive',
      'changeType',
      item.termination ? 'resume' : 'terminate',
      item.freeze ? 'unfreeze' : 'freeze',
    ]
  }
  await page.route(path + '/detail-form', (route) =>
    route.fulfill(
      state.deleted
        ? missing
        : {
            json: {
              ...recordForm,
              recordRevision: item.revision,
              lifecycleActions: rights(),
              followed: state.followed,
              followerCount: state.followed ? 2 : 1,
            },
          },
    ),
  )
  await page.route(path + '/history*', (route) =>
    route.fulfill(state.deleted ? missing : { json: { items: history } }),
  )
  await page.route(project + '/record-schema', (route) =>
    route.fulfill({
      json: {
        configRevision: 1,
        types: [
          {
            id: 'story',
            key: 'story',
            name: 'Story',
            isTask: false,
            disabled: false,
            visibility: 'project',
            fields: [],
            workflows: [],
            terminationReasons: reasons,
          },
        ],
        relations: [],
      } satisfies Api['ProjectRecordSchema'],
    }),
  )
  await page.route(path + '/followers/me', async (route) => {
    const request = checkWrite(route, state.followed ? 'DELETE' : 'PUT')
    expect(request.postData()).toBeNull()
    state.following.push(request.method())
    await source.hold
    if (state.refuseFollow) {
      state.refuseFollow = false
      await route.fulfill({
        status: 403,
        json: { code: 'forbidden', message: 'Cannot follow' },
      })
      return
    }
    state.followed = request.method() === 'PUT'
    await noContent(route)
  })
  await page.route(
    (url) => url.pathname === path + '/followers',
    async (route) => {
      const cursor = new URL(route.request().url()).searchParams.get('cursor')
      const mine = { memberId: actor.id, name: actor.name, followedAt: at }
      if (cursor !== null) expect(cursor).toBe('next')
      await route.fulfill({
        json:
          cursor === null
            ? {
                items: [
                  { memberId: 'liam', name: 'Liam Chen', followedAt: at },
                ],
                ...(state.followed && { nextCursor: 'next' }),
              }
            : { items: [mine] },
      })
    },
  )
  await page.route(path + ':*', async (route) => {
    const request = checkWrite(route, 'POST')
    const action = new URL(request.url()).pathname.slice(path.length + 1)
    const body = request.postDataJSON() as Api['RecordTerminationInput']
    state.changes.push(action)
    if (action === 'restore') state.restoreRevisions.push(body.revision)
    if (body.revision !== item.revision) {
      await route.fulfill({
        status: 409,
        json: { code: 'stale_revision', message: 'Item changed' },
      })
      return
    }
    if (action === 'restore' && state.refuseRestore) {
      await route.fulfill({
        status: 403,
        json: { code: 'forbidden', message: 'Restore denied' },
      })
      return
    }
    expect(rights()).toContain(action === 'restore' ? 'unarchive' : action)
    const note = body.note === undefined ? {} : { note: body.note }
    if (action === 'terminate') {
      expect(body).toEqual({
        revision: item.revision,
        reasonId: 'cancelled',
        note: 'Scope changed',
      })
      item.termination = {
        at,
        memberId: actor.id,
        reasonId: 'cancelled',
        ...note,
      }
      event('terminated', { terminatedAt: at, reasonId: 'cancelled', ...note })
    } else if (action === 'freeze') {
      expect(body).toEqual({
        revision: item.revision,
        note: 'Waiting for sign-off',
      })
      item.freeze = { at, memberId: actor.id, ...note }
      event('frozen', { frozenAt: at, ...note })
    } else {
      expect(body).toEqual({ revision: item.revision })
      switch (action) {
        case 'resume':
          delete item.termination
          event('resumed', { previousTerminatedAt: at })
          break
        case 'unfreeze':
          delete item.freeze
          event('unfrozen', { previousFrozenAt: at })
          break
        case 'archive':
          item.archivedAt = at
          event('archived', { archivedAt: at })
          break
        case 'restore':
          delete item.archivedAt
          event('restored', { previousArchivedAt: at })
          break
        default:
          throw Error('UNEXPECTED_ACTION')
      }
    }
    await route.fulfill({ json: item })
  })
  await page.route(
    (url) => url.pathname === path,
    async (route) => {
      if (route.request().method() === 'GET') {
        await route.fulfill(state.deleted ? missing : { json: item })
        return
      }
      const request = checkWrite(route, 'DELETE')
      expect(new URL(request.url()).search).toBe('?revision=' + item.revision)
      expect(request.postData()).toBeNull()
      state.deleted = true
      state.changes.push('delete')
      event('deleted', { deletedAt: at })
      if (list)
        list.state.rows = list.state.rows.filter(({ id }) => id !== recordId)
      await noContent(route)
    },
  )
  if (!list) {
    await page.route(project + '/records:capabilities', (route) => {
      const request = checkWrite(route, 'POST')
      const { recordIds } = request.postDataJSON() as { recordIds: string[] }
      state.capabilityReads += 1
      return route.fulfill({
        json: {
          configRevision: 1,
          items: recordIds.map((id) => ({
            id,
            actions: [],
            writableFieldIds: [],
            ...(id !== item.id || item.archivedAt !== undefined || state.deleted
              ? { code: 'record_not_found' }
              : {}),
          })),
        },
      })
    })
  }
  await page.route(project + '/records/archived*', (route) => {
    state.archiveReads += 1
    return route.fulfill({
      json: {
        items: item.archivedAt !== undefined && !state.deleted ? [item] : [],
      },
    })
  })
  function entry() {
    return {
      id: recordId,
      displayCode: item.displayCode,
      typeId: item.typeId,
      title: item.title,
      revision: item.revision,
      deletedAt: at,
      deletedByMemberId: actor.id,
      ...(item.archivedAt !== undefined && { archivedAt: item.archivedAt }),
    }
  }
  await page.route(
    (url) => url.pathname === bin,
    (route) => {
      const url = new URL(route.request().url())
      state.binQueries.push(url.search)
      if (!state.recoverable) return route.fulfill({ json: { items: [] } })
      return route.fulfill({ json: { items: state.deleted ? [entry()] : [] } })
    },
  )
  await page.route(bin + '/' + recordId + ':restore', async (route) => {
    const request = checkWrite(route, 'POST')
    expect(state.deleted).toBe(true)
    expect(request.postDataJSON()).toEqual({ revision: item.revision })
    state.deleted = false
    if (list && rows) list.state.rows = rows
    state.changes.push('recover')
    event('recovered', { previousDeletedAt: at })
    await route.fulfill({ json: entry() })
  })
  return { state, advance, source, list }
}

async function open(page: Page, mode: 'page' | 'viewer' = 'page') {
  const server = await serveLifecycle(page, mode)
  await page.goto(recordPath, { waitUntil: 'commit' })
  await expect(main(page).getByRole('heading', { level: 2 })).toHaveText(
    record.title,
    firstPage,
  )
  return server
}

async function follows(page: Page) {
  const { state, source } = await open(page)
  const toggle = button(page, 'Follow')
  const on = button(page, 'Following')
  const count = button(page, '2 followers')
  await expect(button(page, '1 follower')).toBeVisible()
  await toggle.click()
  await expect(count).toBeVisible()
  await expect.poll(() => state.followed).toBe(true)
  await count.click()
  const list = page.getByRole('dialog', { name: 'Followers' })
  await expect(list).toContainText('Liam Chen')
  await expect(list).not.toContainText(member.name)
  await button(list, 'Load more').click()
  await expect(list).toContainText(member.name)
  await page.keyboard.press('Escape')
  await expect(list).toHaveCount(0)
  const releases: (() => void)[] = []
  source.hold = new Promise((resolve) => releases.push(resolve))
  state.refuseFollow = true
  await on.click()
  await expect(toggle).toBeVisible()
  await expect(button(page, '1 follower')).toBeVisible()
  releases[0]?.()
  await expect(toast(page)).toContainText('Couldn’t update following')
  await expect(count).toBeVisible()
  await on.click()
  await expect(button(page, '1 follower')).toBeVisible()
  await expect.poll(() => state.followed).toBe(false)
  expect(state.following).toEqual(['PUT', 'DELETE', 'DELETE'])
  expect(state.item.revision).toBe(record.revision)
}

async function terminates(page: Page) {
  const { state } = await open(page)
  await button(main(page), 'More').click()
  const actions = page.getByRole('menuitem')
  await expect(actions).toHaveText([
    'Copy link',
    'Copy item',
    'Change type',
    'Move to another project',
    'Freeze',
    'Terminate',
    'Archive',
    'Move to recycle bin',
  ])
  await actions.filter({ hasText: 'Terminate' }).click()
  const dialog = page.getByRole('dialog', { name: 'Terminate item' })
  const reason = dialog.getByRole('combobox', { name: /Reason/ })
  await reason.click()
  await expect(page.getByRole('option')).toHaveText([
    'Duplicate',
    'No longer needed',
  ])
  await page.getByRole('option', { name: 'No longer needed' }).click()
  await dialog
    .getByRole('textbox', { name: 'Note (optional)' })
    .fill('Scope changed')
  await button(dialog, 'Terminate').click()
  const notice = main(page)
    .getByRole('region')
    .filter({ hasText: 'Terminated by Maya Patel' })
  await expect(notice).toContainText('No longer needed')
  await expect(notice).toContainText('Scope changed')
  await expect(button(page, 'Edit title')).toHaveCount(0)
  await expect(button(page, 'Edit Notes')).toHaveCount(0)
  await expect(page.getByRole('textbox', { name: 'Comment' })).toBeVisible()
  await expect(button(page, 'Follow')).toBeEnabled()
  await button(notice, 'Resume').click()
  await expect(notice).toHaveCount(0)
  await expect(button(page, 'Edit title')).toBeEnabled()
  expect(state.changes).toEqual(['terminate', 'resume'])
}

async function freezes(page: Page) {
  const { state } = await open(page)
  await choose(page, 'Freeze')
  const dialog = page.getByRole('dialog', { name: 'Freeze item' })
  await dialog
    .getByRole('textbox', { name: 'Note (optional)' })
    .fill('Waiting for sign-off')
  await button(dialog, 'Freeze').click()
  const notice = main(page)
    .getByRole('region')
    .filter({ hasText: 'Frozen by Maya Patel' })
  await expect(notice).toContainText('Waiting for sign-off')
  await expect(button(page, 'Edit title')).toHaveCount(0)
  await expect(page.getByRole('textbox', { name: 'Comment' })).toBeVisible()
  await button(notice, 'Unfreeze').click()
  await expect(button(page, 'Edit title')).toBeEnabled()
  expect(state.changes).toEqual(['freeze', 'unfreeze'])
}

const projectAddress = '/s/design/p/apollo'
const archiveAddress = projectAddress + '/archive'
// An archived item says so, and offers what is left to do with it.
const archivedBar = (scope: Page | Locator) =>
  scope.getByRole('region').filter({ hasText: 'Archived on' })

async function archives(page: Page) {
  const { state } = await open(page)
  await choose(page, 'Archive')
  await expect(page).toHaveURL(projectAddress)
  await expect(toast(page)).toContainText('Archived')
  const receipt = state.item.revision
  await button(toast(page), 'Undo').click()
  await expect.poll(() => state.item.archivedAt).toBeUndefined()
  expect(state.restoreRevisions).toEqual([receipt])
  expect(state.archiveReads).toBe(0)
  expect(state.changes).toEqual(['archive', 'restore'])
  await page.goto(recordPath, { waitUntil: 'commit' })
  await expect(button(page, 'Edit title')).toBeEnabled()
}

async function archivedItem(page: Page) {
  const { state, advance } = await serveLifecycle(page, 'page')
  state.item.archivedAt = at
  advance()
  const revision = state.item.revision
  await page.goto(recordPath, { waitUntil: 'commit' })
  const notice = archivedBar(main(page))
  await expect(notice).toBeVisible(firstPage)
  // Everything is there to read, and nothing to change.
  await expect(main(page).getByRole('heading', { level: 2 })).toHaveText(
    record.title,
  )
  await expect(button(page, 'Edit title')).toHaveCount(0)
  await expect(page.getByRole('textbox', { name: 'Comment' })).toHaveCount(0)
  await button(main(page), 'More').click()
  await expect(page.getByRole('menuitem')).toHaveText([
    'Copy link',
    'Copy item',
    'Restore',
    'Move to recycle bin',
  ])
  await page.keyboard.press('Escape')
  await button(notice, 'Restore').click()
  await expect(button(main(page), 'Edit title')).toBeEnabled()
  await expect(notice).toHaveCount(0)
  await expect(page).toHaveURL(recordPath)
  expect(state.restoreRevisions).toEqual([revision])
  expect(state.archiveReads).toBe(0)
}

async function archiveDrawer(page: Page) {
  const { state, list, advance } = await serveLifecycle(page, 'drawer')
  if (!list) throw Error('EXPECTED_LIST')
  state.item.archivedAt = at
  advance()
  const address = projectAddress + '/m/story'
  const shared = address + '?record=' + recordId
  await page.goto(shared, { waitUntil: 'commit' })
  const drawer = page.getByRole('dialog', {
    name: record.displayCode + ' ' + record.title,
  })
  await button(archivedBar(drawer), 'Restore').click(firstPage)
  await expect(button(drawer, 'Edit title')).toBeEnabled()
  await expect(page).toHaveURL(shared)
  expect(state.archiveReads).toBe(0)
  const reads = list.state.questions.length
  await choose(page, 'Archive', drawer)
  await expect(page).toHaveURL(address)
  // Only the message about it is left.
  await expect(page.getByRole('dialog')).toHaveCount(1)
  await expect(button(toast(page), 'Undo')).toBeVisible()
  await expect.poll(() => list.state.questions.length).toBeGreaterThan(reads)
  const row = button(
    page.getByRole('grid', { name: 'Work items' }),
    record.title,
  )
  await expect(row).toHaveCount(0)
  await button(toast(page), 'Undo').click()
  await expect(row).toBeVisible()
  expect(state.changes).toEqual(['restore', 'archive', 'restore'])
}

async function refusedRestore(page: Page) {
  const { state } = await serveLifecycle(page, 'page')
  state.item.archivedAt = at
  state.refuseRestore = true
  await page.goto(archiveAddress, { waitUntil: 'commit' })
  const row = main(page).getByRole('listitem').filter({ hasText: record.title })
  const restore = button(row, 'Restore ' + record.title)
  await restore.click(firstPage)
  await expect(row).toContainText(
    'You don’t have permission to restore this item.',
  )
  await expect(row.getByRole('link', { name: record.title })).toBeVisible()
  await expect(restore).toBeEnabled()
  expect(state.archiveReads).toBe(1)
  expect(state.capabilityReads).toBe(0)
  state.refuseRestore = false
  await restore.click()
  await expect(row).toHaveCount(0)
  expect(state.changes).toEqual(['restore', 'restore'])
}

async function recycles(page: Page) {
  await page.setViewportSize({ width: 1600, height: 900 })
  const { state, list } = await serveLifecycle(page, 'drawer')
  if (!list) throw Error('EXPECTED_LIST')
  const address = '/s/design/p/apollo/m/story'
  await page.goto(address, { waitUntil: 'commit' })
  const grid = page.getByRole('grid', { name: 'Work items' })
  const row = button(grid, record.title)
  await row.click(firstPage)
  const drawer = page.getByRole('dialog', {
    name: record.displayCode + ' ' + record.title,
  })
  const follow = button(drawer, 'Follow')
  await expect(follow.locator('[data-counted-label]')).toBeVisible()
  await page.setViewportSize({ width: 500, height: 900 })
  await expect(follow.locator('[data-counted-label]')).toBeHidden()
  await expect(follow.locator('svg')).toBeVisible()
  await expect(button(drawer, '1 follower')).toBeVisible()
  await page.setViewportSize({ width: 1600, height: 900 })
  await expect(follow.locator('[data-counted-label]')).toBeVisible()
  await choose(page, 'Move to recycle bin', drawer)
  const dialog = page.getByRole('alertdialog', {
    name: 'Move this item to the recycle bin?',
  })
  await expect(dialog).toContainText(/project/i)
  const reads = list.state.questions.length
  await button(dialog, 'Move to recycle bin').click()
  await expect(page).toHaveURL(address)
  await expect(drawer).toHaveCount(0)
  await expect.poll(() => list.state.questions.length).toBeGreaterThan(reads)
  await expect(row).toHaveCount(0)
  await expect(button(toast(page), 'Undo')).toBeVisible()
  expect(state.binQueries).toEqual(['?limit=100'])
  await page.goto('/s/design/p/apollo', { waitUntil: 'commit' })
  await choose(page, 'Archive and recycle bin')
  await expect(page).toHaveURL('/s/design/p/apollo/archive')
  await page.getByRole('tab', { name: 'Recycle bin' }).click()
  const entry = main(page)
    .getByRole('listitem')
    .filter({ hasText: record.title })
  await expect(entry).toContainText(record.displayCode)
  await expect(entry).toContainText('Story')
  await expect(entry).toContainText(member.name)
  await button(entry, 'Restore ' + record.title).click()
  await expect.poll(() => state.deleted).toBe(false)
  await expect(entry).toHaveCount(0)
  expect(state.changes).toEqual(['delete', 'recover'])
  await page.goto(address, { waitUntil: 'commit' })
  await expect(row).toBeVisible()
  await page.goto(recordPath, { waitUntil: 'commit' })
  await expect(button(page, 'Edit title')).toBeEnabled()
}

async function stale(page: Page) {
  const { state, advance } = await open(page)
  advance()
  state.item.title = 'A newer title'
  await choose(page, 'Archive')
  await expect(toast(page)).toContainText('Somebody else changed this item')
  await expect(main(page).getByRole('heading', { level: 2 })).toHaveText(
    'A newer title',
  )
  await expect(button(page, 'Edit title')).toBeEnabled()
  expect(state.changes).toEqual(['archive'])
  await choose(page, 'Archive')
  await expect(page).toHaveURL(projectAddress)
  await expect(toast(page)).toContainText('Archived')
  const archivedRevision = state.item.revision
  advance()
  await button(toast(page), 'Undo').click()
  await expect(toast(page)).toContainText('Somebody else changed this item')
  expect(state.restoreRevisions).toEqual([archivedRevision])
  expect(state.changes).toEqual(['archive', 'archive', 'restore'])
  expect(state.item.archivedAt).toBe(at)
}

async function reads(page: Page) {
  const { state } = await open(page, 'viewer')
  await expect(button(page, 'Edit title')).toHaveCount(0)
  await button(main(page), 'More').click()
  await expect(page.getByRole('menuitem')).toHaveText(['Copy link'])
  await page.keyboard.press('Escape')
  await expect(button(page, 'Follow')).toBeEnabled()
  state.item.archivedAt = at
  await page.goto(recordPath, { waitUntil: 'commit' })
  await expect(archivedBar(main(page))).toBeVisible()
  await expect(button(main(page), 'Restore')).toHaveCount(0)
  expect(state.archiveReads).toBe(0)
  await page.goto(archiveAddress, { waitUntil: 'commit' })
  const entry = main(page)
    .getByRole('listitem')
    .filter({ hasText: record.title })
  await expect(entry).toContainText('Archived on')
  await expect(entry).not.toContainText(member.name)
  await expect(entry.getByRole('button', { name: /Restore/ })).toHaveCount(0)
  expect(state.capabilityReads).toBe(0)
  expect(state.changes).toHaveLength(0)
}

async function noRecovery(page: Page) {
  const { state } = await open(page)
  state.recoverable = false
  await choose(page, 'Move to recycle bin')
  await button(page.getByRole('alertdialog'), 'Move to recycle bin').click()
  await expect(page).toHaveURL(projectAddress)
  await expect(toast(page)).toContainText('Item moved to the recycle bin')
  await expect(button(toast(page), 'Undo')).toHaveCount(0)
  expect(state.binQueries).toEqual(['?limit=100'])
  expect(state.changes).toEqual(['delete'])
}

async function editsReasons(page: Page) {
  const state = await serveDefinition(page)
  const first = reasons[0]
  Object.assign(state.draft.types[0] ?? {}, { terminationReasons: [first] })
  await page.goto('/s/design/p/apollo/settings?section=termination-reasons', {
    waitUntil: 'commit',
  })
  await button(page, 'Edit “Story”').click(firstPage)
  const dialog = page.getByRole('dialog', {
    name: 'Termination reasons for Story',
  })
  await dialog.getByRole('checkbox', { name: 'Enabled' }).uncheck()
  await button(dialog, 'Add reason').click()
  const next = dialog.getByRole('textbox', { name: /Reason 2/ })
  await expect(next).toBeFocused()
  await button(dialog, 'Save').click()
  await expect(dialog).toContainText('Give every reason a name')
  await next.fill('No longer needed')
  await button(dialog, 'Move No longer needed').press('ArrowUp')
  await button(dialog, 'Save').click()
  await expect(dialog).toHaveCount(0)
  await expect(main(page)).toContainText('1 enabled reason')
  expect(state.draft.types[0]).toEqual({
    ...start.types[0],
    terminationReasons: [
      { id: expect.any(String), name: 'No longer needed' },
      { ...first, disabled: true },
    ],
  })
}

export const lifecycleFlows = [
  [
    'following an item rolls back on refusal and lists followers by page',
    'editor',
    follows,
  ],
  [
    'a termination asks for an enabled reason and can be resumed',
    'admin',
    terminates,
  ],
  ['a frozen item allows comments and can be unfrozen', 'editor', freezes],
  ['an archive can be undone with the new revision', 'admin', archives],
  ['an archived item can be read and restored in place', 'admin', archivedItem],
  [
    'an archived drawer restores in place and closes on archive',
    'admin',
    archiveDrawer,
  ],
  ['a refused archive restore stays on its row', 'editor', refusedRestore],
  [
    'deletion without a matching first page entry has no undo',
    'editor',
    noRecovery,
  ],
  [
    'a drawer closes on delete and the project recycle bin restores the item',
    'admin',
    recycles,
  ],
  ['a stale item waits for a new lifecycle decision', 'admin', stale],
  [
    'a viewer can copy the link and read the archive without restoring',
    'viewer',
    reads,
  ],
  [
    'an administrator orders and disables termination reasons',
    'admin',
    editsReasons,
  ],
] as const
