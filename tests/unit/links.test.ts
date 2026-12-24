import { expect, it } from 'vitest'
import {
  endsOf,
  groupLinks,
  linkTo,
} from '../../domains/work-items/src/links/ends'
import { relations } from '../browser/session'

it('gives a type each end of its relations', () => {
  expect(endsOf(relations, 'story').map(({ name }) => name)).toEqual([
    'Tasks',
    'Blocks',
    'Blocked by',
  ])
  expect(endsOf(relations, 'task')).toEqual([
    {
      key: 'parts:inbound',
      relationId: 'parts',
      direction: 'inbound',
      name: 'Story',
      otherTypeId: 'story',
    },
  ])
})

it('points a link from the source to the target', () => {
  const [, out, back] = endsOf(relations, 'story')
  if (!out || !back) throw Error('Expected both ends')
  expect(linkTo(out, 'a', 'b')).toEqual({
    relationId: 'blocks',
    sourceId: 'a',
    targetId: 'b',
  })
  const incoming = linkTo(back, 'a', 'b')
  expect(incoming).toEqual({
    relationId: 'blocks',
    sourceId: 'b',
    targetId: 'a',
  })
  const item = {
    ...incoming,
    direction: back.direction,
    record: { id: 'b', typeId: 'story', title: 'B' },
  }
  expect(groupLinks([out, back], [item])).toEqual([
    { end: back, items: [item] },
  ])
})
