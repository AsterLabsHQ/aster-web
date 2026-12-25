import { readdirSync } from 'node:fs'
import { json, read } from './run.mjs'

const root = 'packages/i18n/src/'
export const areas = readdirSync(root + 'texts')
export const languages = Object.keys(
  json('tooling/budgets.json').shell.languages,
)
// The folders with texts. Each holds one file for each language.
export const textFolders = [
  'start',
  'stories',
  ...areas.map((area) => 'texts/' + area),
].map((folder) => root + folder + '/')
// Whether a module is one of those files.
export const isTextFile = (id) =>
  textFolders.some((folder) =>
    languages.some((name) => id.endsWith('/' + folder + name + '.json')),
  )

// The folders that a file joins.
const joinedIn = (text, ending) =>
  Array.from(text.matchAll(/ from '([^']+)'/g), ([, spec]) => spec)
    .filter((spec) => spec.startsWith('./texts/') && spec.endsWith(ending))
    .map((spec) => spec.slice('./texts/'.length, spec.length - ending.length))
// Those whose texts load beside the first page. `apps/web` shows them only in parts that
// load by themselves.
export const laterAreas = joinedIn(read(root + 'en-later.ts'), '/en.json')

// What is wrong with the way the folders are joined. A folder that is not joined would show
// the names of its texts, and so would one that does not wait for its file.
export function wrongJoins(textOf) {
  const wrong = []
  const check = (ok, message) => ok || wrong.push(message)
  const same = (a, b) => a.toSorted().join() === b.toSorted().join()
  for (const name of languages) {
    const first = joinedIn(textOf(name + '.ts'), '/' + name + '.json')
    const later = joinedIn(textOf(name + '-later.ts'), '/' + name + '.json')
    check(same([...first, ...later], areas), name)
    check(same(later, laterAreas), name + '-later')
  }
  check(same(joinedIn(textOf('stories.ts'), ''), areas), 'stories')
  for (const area of areas) {
    const waits = textOf('texts/' + area + '/index.ts').includes(
      'createLaterMessages<',
    )
    check(waits === laterAreas.includes(area), area)
  }
  return wrong
}

// The texts that stand in the wrong folder. Each part of the app uses all of its own, and
// at least two parts use a shared one. `parts`: the words in the code of each part.
export function misplaced(textsOf, parts) {
  return areas.flatMap((area) =>
    Object.keys(textsOf(area))
      .filter((key) => {
        const name = baseOf(key)
        const users = [...parts].filter(([, words]) => words.has(name))
        return area === 'shared'
          ? users.length < 2
          : users.every(([part]) => part !== area)
      })
      .map((key) => area + '/' + key),
  )
}

const forms = /_(?:one|other)$/
const baseOf = (key) => key.replace(forms, '')

// The values that each text takes, as its words name them: `{ inboxCount: ['count'] }`.
// One language can leave out what another one says, so this looks at all of them.
export function valuesOf(...files) {
  const values = new Map()
  for (const [key, text] of files.flatMap(Object.entries)) {
    const names =
      values.get(baseOf(key)) ?? new Set(forms.test(key) ? ['count'] : [])
    for (const [, name] of text.matchAll(/{{(\w+)(?:, \w+)?}}/g))
      names.add(name)
    if (names.size > 0) values.set(baseOf(key), names)
  }
  return Object.fromEntries(
    Array.from(values, ([key, names]) => [
      key,
      [...names].toSorted((a, b) => a.localeCompare(b)),
    ]),
  )
}
