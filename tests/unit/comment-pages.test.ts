import { expect, test } from 'vitest'
import {
  deletedComment,
  withChanged,
  withoutReply,
  withReply,
  withWishes,
} from '../../domains/work-items/src/record/comment-pages'

const comment = {
  id: 'root',
  body: 'Why?',
  authorMemberId: 'liam',
  revision: 1,
  createdAt: '2026-12-01T09:30:00Z',
  updatedAt: '2026-12-01T09:30:00Z',
  replyCount: 1,
  reactions: [],
  files: [],
}
const page = { items: [comment, { ...comment, id: 'other', replyCount: 0 }] }

const reply = (id: string) => {
  const { replyCount: _, ...plain } = comment
  return { ...plain, id, parentCommentId: 'root' }
}
const idsOf = (items: readonly { id: string }[] | undefined) =>
  items?.map(({ id }) => id)

test('a deleted comment stays until its last reply is gone', () => {
  const withRights = {
    ...page,
    items: page.items.map((one) => ({
      ...one,
      actions: ['update', 'delete'] as const,
    })),
  }
  const deleted = withChanged(withRights, 'root', deletedComment)
  expect(deleted.items[0]).toEqual({
    id: 'root',
    body: '',
    deleted: true,
    revision: 1,
    createdAt: comment.createdAt,
    updatedAt: comment.updatedAt,
    replyCount: 1,
    reactions: [],
    files: [],
  })
  const more = withReply(deleted, 'root', reply('late'))
  expect(more.items[0]?.replyCount).toBe(2)
  expect(idsOf(withoutReply(deleted, 'root', 'late').items)).toEqual(['other'])
  expect(idsOf(withChanged(page, 'other', deletedComment).items)).toEqual([
    'root',
  ])
  // A comment that nobody deleted stays without replies.
  expect(withoutReply(page, 'root', 'late').items[0]?.replyCount).toBe(0)
})

test('a comment shows its three newest replies and follows their changes', () => {
  let current: Parameters<typeof withReply>[0] = page
  for (const id of ['a', 'b', 'c', 'd'])
    current = withReply(current, 'root', reply(id))
  const latest = () => current.items[0]?.latestReplies
  expect(current.items[0]?.replyCount).toBe(5)
  expect(idsOf(latest())).toEqual(['b', 'c', 'd'])
  current = withChanged(current, 'c', (one) => ({ ...one, body: 'Because' }))
  expect(latest()?.map(({ body }) => body)).toEqual(['Why?', 'Because', 'Why?'])
  current = withoutReply(current, 'root', 'c')
  expect(current.items[0]?.replyCount).toBe(4)
  expect(idsOf(latest())).toEqual(['b', 'd'])
  // The other comment has no replies and gets none.
  expect(current.items[1]).toEqual(page.items[1])
})

test('a press on a reaction counts before the server knows it', () => {
  const heart = {
    key: 'heart',
    count: 2,
    reactedByMe: true,
    memberIds: ['maya', 'liam'],
  } as const
  const eyes = { ...heart, key: 'eyes', count: 1, reactedByMe: false } as const
  expect(withWishes([eyes, heart], undefined, 'maya')).toEqual([heart, eyes])
  expect(
    withWishes(
      [eyes, heart],
      new Map([
        ['heart', false],
        ['eyes', true],
        ['rocket', true],
        ['laugh', false],
      ]),
      'maya',
    ),
  ).toEqual([
    { key: 'heart', count: 1, reactedByMe: false, memberIds: ['liam'] },
    { key: 'eyes', count: 2, reactedByMe: true, memberIds: ['liam', 'maya'] },
    { key: 'rocket', count: 1, reactedByMe: true, memberIds: ['maya'] },
  ])
  // The server already knows it.
  expect(withWishes([heart], new Map([['heart', true]]), 'maya')).toEqual([
    heart,
  ])
  const only = { ...heart, count: 1, memberIds: ['maya'] }
  expect(withWishes([only], new Map([['heart', false]]), 'maya')).toEqual([])
})
