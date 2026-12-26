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
  expect(shown(found('Plan the LAUNCH', 'Plan the LAUNCH', 9, 15))).toEqual([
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
  expect(shown(found('One Two Three', 'Two Three', 0, 3))).toEqual([
    'One ',
    '[Two]',
    ' Three',
  ])
})

it('keeps the original letters and counts a run of spaces once in the excerpt', () => {
  expect(shown(found('Oﬃce plan', 'Oﬃce plan', 5, 9))).toEqual([
    'Oﬃce ',
    '[plan]',
  ])
  expect(shown(found('Oﬃce plan', 'Oﬃce plan', 1, 2))).toEqual([
    'O',
    '[ﬃ]',
    'ce plan',
  ])
  expect(shown(found('Cafe\u0301 plan™', 'Cafe\u0301 plan™', 6, 10))).toEqual([
    'Cafe\u0301 ',
    '[plan]',
    '™',
  ])
  expect(shown(found('🚀  Ship\t  it now', 'Ship it', 5, 7))).toEqual([
    '🚀  Ship\t  ',
    '[it]',
    ' now',
  ])
  expect(shown(found('Plan plan', 'plan', 0, 4))).toEqual(['Plan ', '[plan]'])
})

it('marks nothing when the places cannot be told', () => {
  expect(shown(found('Plan', '', 0, 3))).toEqual(['Plan'])
  expect(shown(found('Plan', 'Plan', 4, 9))).toEqual(['Plan'])
  expect(shown(found('Plan now', 'Plan', 2, 7))).toEqual(['Plan now'])
  expect(shown(found('Plan', 'plan', 0, 4))).toEqual(['Plan'])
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
  // Every letter stays once, whatever the ranges say.
  const odd = [
    { start: 5, end: 2 },
    { start: 6, end: 8 },
  ]
  expect(markedParts('abcdef', odd)).toEqual([
    { at: 0, text: 'abcdef', marked: false },
  ])
})
