import type { Page } from '@playwright/test'
import { record, recordId } from './records'
import { projects } from './session'

const times = {
  createdAt: '2026-12-20T08:00:00Z',
  updatedAt: '2026-12-22T08:00:00Z',
}
type Match = {
  scope: 'title' | 'description' | 'comment'
  text: string
  highlights: { start: number; end: number }[]
}
const item = (
  id: string,
  title: string,
  projectId: string,
  statusCategory = 'todo',
) => ({
  id,
  kind: 'work_item',
  projectId,
  spaceId: 'design',
  apiPath: '/open/v1/projects/' + projectId + '/records/' + id,
  title,
  typeId: 'story',
  status: 'open',
  statusCategory,
  archived: false,
  ...times,
})
const other = (index: number) =>
  '01981f3e-0000-7d3a-9c41-' + index.toString(16).padStart(12, '0')
const items = [
  {
    ...item(recordId, record.title, 'apollo'),
    displayCode: record.displayCode,
  },
  item(other(1), 'Plan the launch', 'voyager', 'done'),
  item(other(2), 'Weekly numbers', 'voyager'),
]
const notes = new Map([[other(2), 'The board reads the Plan every Friday']])
const catalog = projects.map(({ id, name, spaceId }) => ({
  id,
  kind: 'project',
  projectId: id,
  spaceId,
  apiPath: '/open/v1/projects/' + id + '/workspace',
  title: name,
  ...times,
}))

function matched<Found extends { title: string }>(found: Found, match: Match) {
  const { scope, text, highlights } = match
  return { ...found, matchedScopes: [scope], snippet: { text, highlights } }
}
function search<
  Found extends { id: string; title: string; displayCode?: string },
>(all: readonly Found[], query: string) {
  const words = query.toLowerCase()
  return all.flatMap((found) => {
    if (found.displayCode?.toLowerCase().startsWith(words) === true)
      return [
        matched(found, { scope: 'title', text: found.title, highlights: [] }),
      ]
    for (const [scope, text] of [
      ['title', found.title],
      ['description', notes.get(found.id) ?? ''],
    ] as const) {
      const at = text.toLowerCase().indexOf(words)
      if (at >= 0) {
        const start = Array.from(text.slice(0, at)).length
        return [
          matched(found, {
            scope,
            text,
            highlights: [{ start, end: start + Array.from(words).length }],
          }),
        ]
      }
    }
    return []
  })
}

export const searchAnswer = (query: string, more = false) => ({
  groups: [
    {
      category: 'work_items',
      items: search(items, query),
      ...(more && { nextCursor: 'next' }),
    },
    { category: 'projects', items: search(catalog, query) },
  ],
})
export const recentAnswer = (visited: readonly string[]) => ({
  items: visited.flatMap((id) =>
    items
      .filter((one) => one.id === id)
      .map((one) => ({
        ...one,
        matchedScopes: [],
        snippet: { text: '', highlights: [] },
        accessedAt: times.updatedAt,
      })),
  ),
})

// The part of the server that finds things and remembers what the member opened.
export async function serveSearch(page: Page) {
  const state = {
    asked: [] as unknown[],
    visited: [] as string[],
    down: false,
    more: false,
    // Set it to let an answer wait.
    hold: undefined as Promise<undefined> | undefined,
  }
  await page.route('/open/v1/search', async (route) => {
    const body = route.request().postDataJSON() as { query: string }
    state.asked.push(body)
    const { down } = state
    await state.hold
    if (down) await route.fulfill({ status: 503 })
    else await route.fulfill({ json: searchAnswer(body.query, state.more) })
  })
  await page.route('/open/v1/me/recent-items', async (route) => {
    const visit = route.request().postDataJSON() as { id: string } | null
    if (visit) {
      state.visited = [visit.id, ...state.visited]
      await route.fulfill({ status: 204 })
      return
    }
    await route.fulfill({ json: recentAnswer(state.visited) })
  })
  return state
}
