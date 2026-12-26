import { describe, expect, it } from 'vitest'
import { addressAtEnd, toAddress } from '../../packages/editor/src/address'
import {
  pastedText,
  peopleIn,
  plainText,
  sendable,
  textOf,
  untouched,
} from '../../packages/editor/src/content'
import { toDocument } from '../../packages/editor/src/document'
import { findPeople, queryAt } from '../../packages/editor/src/mention-query'
import { schema } from '../../packages/editor/src/schema'
import { parse } from '../../packages/markdown/src/index'
import { bytes } from '../../packages/ui/src/text-checks'

const read = (text: string) => schema.nodeFromJSON(toDocument(parse(text)))
const paste = (text: string) =>
  textOf(schema.node('doc', null, pastedText(text, schema).content))

describe('the @ that opens the list', () => {
  it.each([
    ['@', ''],
    ['Hello @an', 'an'],
    ['(@an', 'an'],
    ['请@林', '林'],
    ['Ask @Ana Lin', 'Ana Lin'],
    ['ops@example.com @an', 'an'],
    ['请看https://example.com，@an', 'an'],
    ['ユーザー@an', 'an'],
  ])('opens in %j', (text, query) => {
    expect(queryAt(text)).toEqual({ start: text.lastIndexOf('@'), text: query })
  })
  it.each([
    'ops@example',
    'https://example.com/@ops',
    'www.example.com/@ops',
    '@ ',
    'none',
    '@' + 'a'.repeat(41),
    '@\uFFFC',
  ])('stays closed in %j', (text) => {
    expect(queryAt(text)).toBeUndefined()
  })
})

describe('the people in the list', () => {
  const person = (name: string, kind: 'member' | 'agent') => ({
    id: name,
    name,
    kind,
  })
  const people = [
    ...Array.from({ length: 9 }, (_, n) =>
      person(`Member ${String(n)}`, 'member'),
    ),
    ...Array.from({ length: 5 }, (_, n) =>
      person(`Agent ${String(n)}`, 'agent'),
    ),
  ]
  it('keeps places for both groups', () => {
    const groups = findPeople(people, '')
    expect(groups.map(({ id, people }) => [id, people.length])).toEqual([
      ['member', 5],
      ['agent', 3],
    ])
  })
  it('gives free places to the other group', () => {
    const few = [...people.slice(0, 2), ...people.slice(9)]
    expect(findPeople(few, '').map(({ people }) => people.length)).toEqual([
      2, 5,
    ])
    const none = people.filter(({ kind }) => kind === 'member')
    expect(findPeople(none, '').map(({ people }) => people.length)).toEqual([8])
  })
  it('puts the start of a name before the start of a word and the middle', () => {
    const names = ['Diana', 'Lee Ann', 'Ann Lee'].map((name) =>
      person(name, 'member'),
    )
    expect(
      findPeople(names, 'AN').map(({ people }) => people.map((p) => p.name)),
    ).toEqual([['Ann Lee', 'Lee Ann', 'Diana']])
  })
  it('puts the group with the best match first', () => {
    const both = [person('Diana', 'member'), person('Analyst', 'agent')]
    expect(findPeople(both, 'an').map(({ id }) => id)).toEqual([
      'agent',
      'member',
    ])
  })
  it('finds nobody', () => {
    expect(findPeople(people, 'zzz')).toEqual([])
  })
})

describe('an address at the end of the text', () => {
  it.each([
    ['See https://example.com', 'https://example.com', 'https://example.com'],
    ['See www.example.com.', 'www.example.com', 'http://www.example.com'],
    ['(https://example.com/a)', 'https://example.com/a', undefined],
    ['请看https://example.com。', 'https://example.com', undefined],
    ['https://example.com谢谢', 'https://example.com', undefined],
  ])('finds the one in %j', (text, shown, href = shown) => {
    const found = addressAtEnd(text)
    expect(text.slice(found?.start, found?.end)).toBe(shown)
    expect(found?.href).toBe(href)
  })
  it.each([
    'none',
    'https://example.com then',
    'https://',
    '*https://example.com*',
  ])('finds none in %j', (text) => {
    expect(addressAtEnd(text)).toBeUndefined()
  })
})

describe('an address in the link field', () => {
  it.each([
    ['https://example.com', 'https://example.com'],
    [' example.com/a?b=c#d ', 'https://example.com/a?b=c#d'],
    ['example.com:8080', 'https://example.com:8080'],
    ['ops@example.com', 'mailto:ops@example.com'],
  ])('completes %j', (typed, address) => {
    expect(toAddress(typed)).toBe(address)
  })
  it.each([
    '',
    'word',
    'two words.com',
    'javascript:alert(1)',
    'data:text/html,x',
    '//example.com',
    'example.com:8080:1',
  ])('refuses %j', (typed) => {
    expect(toAddress(typed)).toBeUndefined()
  })
})

it('counts bytes as the server does', () => {
  for (const text of ['', 'abc', 'é', '中文', '👩‍💻', 'a中é👍\n'])
    expect(bytes(text), text).toBe(new TextEncoder().encode(text).length)
})

it('pastes a heading as a bold line and drops a rule', () => {
  expect(paste('# Plan\n\n---\n\n- one\n- two')).toBe(
    '**Plan**\n\n- one\n- two',
  )
})

it('keeps a pasted heading where headings belong', () => {
  const slice = pastedText('# Plan\n\n---\n\n> ## Later', schema, true)
  expect(textOf(schema.node('doc', null, slice.content))).toBe(
    '# Plan\n\n> ## Later',
  )
})

it('pastes a heading in a quote as a bold line too', () => {
  expect(paste('> # Plan\n>\n> ---\n>\n> - # one')).toBe(
    '> **Plan**\n>\n> - **one**',
  )
})

it('pastes plain text with every sign', () => {
  const slice = plainText('**a**\r\n- b\n\n1. c', schema, [])
  const doc = schema.node('doc', null, slice.content)
  expect(doc.textBetween(0, doc.content.size, '|', '/')).toBe('**a**/- b|1. c')
})

it('sends the name that the member has now', () => {
  const id = '00000000-0000-4000-8000-000000000001'
  const text = `Ask [Old name](aster:member/${id}) or [Left](aster:member/${id.replace('1', '2')})`
  expect(textOf(read(text), new Map([[id, 'Maya']]))).toBe(
    text.replace('Old name', 'Maya'),
  )
})

it('knows whether there is something to send', () => {
  expect(untouched(read(''))).toBe(true)
  expect(sendable(read(''))).toBe(false)
  expect(untouched(read('-'))).toBe(false)
  expect(sendable(read('-'))).toBe(false)
  expect(sendable(read('text'))).toBe(true)
  expect(sendable(read('| a |\n| - |\n| b |'))).toBe(true)
})

it('names each mentioned person once', () => {
  const mention = schema.nodes.mention?.create({ memberId: 'ana', name: 'Ana' })
  const other = schema.nodes.mention?.create({ memberId: 'bo', name: 'Bo' })
  if (!mention || !other) throw Error('No mention')
  const line = schema.node('paragraph', null, [mention, other, mention])
  expect(peopleIn(schema.node('doc', null, [line]))).toEqual(['ana', 'bo'])
  const id = '00000000-0000-4000-8000-000000000001'
  const link = `[Maya](aster:member/${id})`
  expect(peopleIn(read(`| a |\n| - |\n| **${link}** |\n\n${link}`))).toEqual([
    id,
  ])
})
