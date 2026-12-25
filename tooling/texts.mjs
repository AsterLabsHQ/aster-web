import { readdirSync } from 'node:fs'

const root = 'packages/i18n/src/'
const areas = readdirSync(root + 'texts')
// The folders with texts. Each holds one file for each language.
export const textFolders = [
  'start',
  'stories',
  ...areas.map((area) => 'texts/' + area),
].map((folder) => root + folder + '/')
// Whether a module is one of those files.
export const isTextFile = (id) =>
  textFolders.some((folder) =>
    ['en', 'zh-CN'].some((name) => id.endsWith('/' + folder + name + '.json')),
  )

// The texts that stand in the wrong folder. Each part of the app uses all of its own, and
// at least two parts use a shared one. `parts`: the code of each part.
export function misplaced(textsOf, parts) {
  const names = new Map(
    Array.from(parts, ([part, code]) => [
      part,
      new Set(Array.from(code.matchAll(/'(\w+)'/g), ([, name]) => name)),
    ]),
  )
  return areas.flatMap((area) =>
    Object.keys(textsOf(area))
      .filter((key) => {
        const name = key.replace(/_(?:one|other)$/, '')
        const users = [...names].filter(([, used]) => used.has(name))
        return area === 'shared'
          ? users.length < 2
          : users.every(([part]) => part !== area)
      })
      .map((key) => area + '/' + key),
  )
}
