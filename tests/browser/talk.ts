import type { Page, Route } from '@playwright/test'
import type { SavedFile, SavedFiles } from './files'
import { member } from './session'

type Reaction = {
  key: string
  count: number
  reactedByMe: boolean
  memberIds: string[]
}
export type SavedComment = {
  id: string
  recordId: string
  body: string
  authorMemberId?: string
  revision: number
  createdAt: string
  updatedAt: string
  mentionMemberIds: string[]
  files: SavedFile[]
  reactions: Reaction[]
  replyCount?: number
  parentCommentId?: string
  deleted?: true
}
type Talk = {
  // The newest first.
  comments: SavedComment[]
  // The oldest first.
  replies: SavedComment[]
  unread: boolean
  moderates: boolean
  older: number
  corrections: number
  keys: (string | undefined)[]
  hold: Promise<void> | undefined
}

// What people say about the item, with replies and reactions.
export async function serveTalk(
  page: Page,
  base: string,
  state: Talk,
  {
    first,
    oldest,
    refused,
    files,
  }: {
    first: SavedComment
    oldest: SavedComment
    refused: (route: Route) => Promise<boolean>
    files: SavedFiles
  },
) {
  let count = 0
  const conflict = (route: Route) =>
    route.fulfill({
      status: 409,
      json: { code: 'stale_revision', message: '' },
    })
  const all = () => [...state.comments, ...state.replies]
  // Only a reading says what this person may do.
  const shown = (one: SavedComment) => {
    const own = one.authorMemberId === member.memberId
    const actions = [
      ...(own ? ['update'] : []),
      ...(own || state.moderates ? ['delete'] : []),
    ]
    return { ...one, ...(actions.length > 0 && !one.deleted && { actions }) }
  }
  const answersTo = (parent: string) =>
    state.replies
      .filter(({ parentCommentId }) => parentCommentId === parent)
      .map(shown)
  const root = (one: SavedComment) => {
    const latestReplies = answersTo(one.id).slice(-3)
    return { ...shown(one), ...(latestReplies.length > 0 && { latestReplies }) }
  }
  await page.route(base + '/comments?*', async (route) => {
    const query = new URL(route.request().url()).searchParams
    const older = query.has('cursor')
    if (older) state.older += 1
    if (state.unread) {
      await route.fulfill({ status: 503 })
      return
    }
    const parent = query.get('parentId')
    await route.fulfill({
      json:
        parent !== null
          ? {
              items: answersTo(parent),
            }
          : older
            ? { items: [root(oldest)] }
            : { items: state.comments.map(root), nextCursor: 'older' },
    })
  })
  await page.route(base + '/comments', async (route) => {
    state.keys.push(route.request().headers()['idempotency-key'])
    await state.hold
    if (await refused(route)) return
    const {
      body,
      parentCommentId,
      fileIds = [],
    } = route.request().postDataJSON() as {
      body: string
      parentCommentId?: string
      fileIds?: string[]
    }
    const { replyCount: _, ...plain } = first
    count += 1
    const added: SavedComment = {
      ...plain,
      id: `7a2d3b45-1c6e-4d9f-8b82-3e4f5a6b7c${String(count).padStart(2, '0')}`,
      body,
      authorMemberId: member.memberId,
      files: files.filesOf(fileIds),
      reactions: [],
      createdAt: '2026-12-03T09:00:00Z',
      updatedAt: '2026-12-03T09:00:00Z',
      ...(parentCommentId === undefined
        ? { replyCount: 0 }
        : { parentCommentId }),
    }
    const answered = state.comments.find(({ id }) => id === parentCommentId)
    if (answered) {
      state.replies.push(added)
      answered.replyCount = (answered.replyCount ?? 0) + 1
    } else state.comments.unshift(added)
    await route.fulfill({ status: 201, json: added })
  })
  await page.route(base + '/comments/*/reactions/*', async (route) => {
    await state.hold
    if (await refused(route)) return
    const [, id, key = ''] =
      /comments\/([^/]+)\/reactions\/([^/]+)$/.exec(route.request().url()) ?? []
    const found = all().find((one) => one.id === id)
    if (!found) {
      await route.fulfill({ status: 404, json: { code: 'not_found' } })
      return
    }
    const on = route.request().method() === 'PUT'
    const before = found.reactions.find((one) => one.key === key)
    const others = (before?.memberIds ?? []).filter(
      (one) => one !== member.memberId,
    )
    const memberIds = on ? [...others, member.memberId] : others
    found.reactions = [
      ...found.reactions.filter((one) => one.key !== key),
      ...(memberIds.length === 0
        ? []
        : [{ key, count: memberIds.length, reactedByMe: on, memberIds }]),
    ].sort((a, b) => a.key.localeCompare(b.key))
    await route.fulfill({ json: { reactions: found.reactions } })
  })
  async function remove(route: Route) {
    const url = new URL(route.request().url())
    const found = all().find(({ id }) => url.pathname.endsWith(id))
    if (!found || String(found.revision) !== url.searchParams.get('revision')) {
      await conflict(route)
      return
    }
    const answered = state.comments.find(
      ({ id }) => id === found.parentCommentId,
    )
    if (answered) answered.replyCount = (answered.replyCount ?? 1) - 1
    state.replies = state.replies.filter((one) => one !== found)
    if (answered?.deleted && answered.replyCount === 0)
      state.comments = state.comments.filter((one) => one !== answered)
    if ((found.replyCount ?? 0) > 0) {
      delete found.authorMemberId
      Object.assign(found, {
        body: '',
        deleted: true,
        reactions: [],
        files: [],
      })
    } else state.comments = state.comments.filter((one) => one !== found)
    await route.fulfill({ status: 204 })
  }
  await page.route(base + '/comments/*', async (route) => {
    if (route.request().method() === 'DELETE') {
      if (!(await refused(route))) await remove(route)
      return
    }
    const { body, revision: seen } = route.request().postDataJSON() as {
      body: string
      revision: number
    }
    state.corrections += 1
    await state.hold
    if (await refused(route)) return
    const found = all().find(({ id }) => route.request().url().endsWith(id))
    if (!found || found.revision !== seen) {
      await conflict(route)
      return
    }
    found.body = body
    found.revision += 1
    found.updatedAt = '2026-12-03T10:00:00Z'
    await route.fulfill({ json: found })
  })
}
