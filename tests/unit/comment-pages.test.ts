import { expect, test } from 'vitest'
import {
  withoutComment,
  withReplies,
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

test('a deleted comment stays until its last reply is gone', () => {
  const deleted = withoutComment(page, 'root')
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
  expect(withReplies(deleted, 'root', 1).items[0]?.replyCount).toBe(2)
  expect(withReplies(deleted, 'root', -1).items.map(({ id }) => id)).toEqual([
    'other',
  ])
  expect(withoutComment(page, 'other').items.map(({ id }) => id)).toEqual([
    'root',
  ])
  // A comment that nobody deleted stays without replies.
  expect(withReplies(page, 'root', -1).items[0]?.replyCount).toBe(0)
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
