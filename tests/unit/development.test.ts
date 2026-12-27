import { expect, it } from 'vitest'
import {
  isAddress,
  readAddress,
} from '../../domains/work-items/src/development/address'

it('reads the kind and the title from the address of a code host', () => {
  const at = (path: string) => readAddress('https://code.test/team/app' + path)
  expect(at('/pull/12')).toEqual({ kind: 'pull_request', title: 'app #12' })
  expect(at('/-/merge_requests/7/diffs?tab=1#note')).toEqual({
    kind: 'pull_request',
    title: 'app #7',
  })
  expect(at('/pulls/3')).toEqual({ kind: 'pull_request', title: 'app #3' })
  expect(at('/commit/0a1b2c3d4e5f60718293a4b5c6d7e8f901234567')).toEqual({
    kind: 'commit',
    title: 'app 0a1b2c3d',
  })
  expect(at('/tree/feat/trailer%2Fcut')).toEqual({
    kind: 'branch',
    title: 'feat/trailer/cut',
  })
  expect(at('/src/branch/main')).toEqual({ kind: 'branch', title: 'main' })
  expect(at('')).toBeUndefined()
  expect(at('/pull/new')).toBeUndefined()
  expect(readAddress('code.test/team/app/pull/12')).toBeUndefined()
})

it('takes only the addresses that the server takes', () => {
  for (const good of [
    'https://code.test/team/app',
    'http://localhost:3000',
    'https://code.test?a=1',
    'https://code.test/@team/app',
  ])
    expect(isAddress(good), good).toBe(true)
  for (const bad of [
    '',
    'code.test',
    'ftp://code.test',
    'https://',
    'https://me:secret@code.test/',
    'https://code.test/a b',
    'https://code.test/"a"',
    'https://code.test/' + 'a'.repeat(2048),
  ])
    expect(isAddress(bad), bad).toBe(false)
})
