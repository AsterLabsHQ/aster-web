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

// What the file of a language, or the examples, leaves out. A folder that is not joined
// there would show the names of its texts.
export function unjoined(file, ending, text = read(root + file)) {
  const joined = Array.from(
    text.matchAll(/ from '([^']+)'/g),
    ([, spec]) => spec,
  )
  return areas.filter((area) => !joined.includes('./texts/' + area + ending))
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
