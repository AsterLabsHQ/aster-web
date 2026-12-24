import { expect, it } from 'vitest'
import { titleRanges } from '../../domains/search/src/match'
import { markedParts } from '../../packages/ui/src/marked-parts'

const found = (title: string, text: string, start: number, end: number) => ({
  id: 'one',
  spaceId: 'design',
  title,
  match: { place: 'title' as const, text, ranges: [{ start, end }] },
})
const shown = (one: ReturnType<typeof found>) =>
  markedParts(one.title, titleRanges(one)).map(({ text, marked }) =>
    marked ? '[' + text + ']' : text,
  )

it('marks the match in the title as a person wrote it', () => {
  expect(shown(found('Plan the LAUNCH', 'plan the launch', 9, 15))).toEqual([
    'Plan the ',
    '[LAUNCH]',
  ])
  // An emoji is one code point and two units of a string.
  expect(shown(found('🚀 登录页面', '🚀 登录页面', 2, 4))).toEqual([
    '🚀 ',
    '[登录]',
    '页面',
  ])
  // The server cuts a long title.
  expect(shown(found('One Two Three', 'two three', 0, 3))).toEqual([
    'One ',
    '[Two]',
    ' Three',
  ])
})

it('marks nothing when the places cannot be told', () => {
  // The normalized title is longer.
  expect(shown(found('Office', 'office', 0, 6))).toEqual(['[Office]'])
  expect(shown(found('Oﬃce plan', 'office plan', 7, 11))).toEqual(['Oﬃce plan'])
  expect(shown(found('Renamed', 'the old name', 0, 3))).toEqual(['Renamed'])
})

it('cuts a text at several places', () => {
  expect(
    markedParts('abcdef', [
      { start: 0, end: 1 },
      { start: 1, end: 2 },
      { start: 4, end: 9 },
    ]),
  ).toEqual([
    { at: 0, text: 'a', marked: true },
    { at: 1, text: 'b', marked: true },
    { at: 2, text: 'cd', marked: false },
    { at: 4, text: 'ef', marked: true },
  ])
  expect(markedParts('', [])).toEqual([])
})
