import { readdirSync } from 'node:fs'
import { isDeepStrictEqual } from 'node:util'
import { parseSync } from 'oxc-parser'
import { json, read } from './run.mjs'

const organizationAreas = new Map([
  ['applications', 'applications'],
  ['teams', 'planning-teams'],
  ['work-calendar', 'work-calendar'],
  ['member-hours', 'member-hours'],
  ['invitations', 'invitations'],
])

// A part can have a separate bundle for pages that open later.
export function textArea(file) {
  if (
    /^domains\/project-settings\/src\/(color-picker\.tsx|colors\.ts|fields\/format-editor\.tsx|nodes\/tip-editor\.tsx)$/.test(
      file,
    )
  )
    return 'field-settings'
  if (
    /^domains\/work-items\/src\/(create\/line-picker|nodes\/tip-confirmation)\.tsx$/.test(
      file,
    )
  )
    return 'item-workflow'
  if (file === 'apps/web/src/organization-sections.ts') return 'organization'
  if (file.startsWith('domains/organization/src/'))
    return organizationAreas.get(file.split('/')[3]) ?? 'organization'
  if (
    /^domains\/project-settings\/src\/automation\/(triggers\/|triggers\.ts$|schedule-lines\.ts$|scheduled-events\.ts$)/.test(
      file,
    )
  )
    return 'automation-events'
  if (file.startsWith('domains/project-settings/src/automation/'))
    return 'automation'
  if (
    /^domains\/identity\/src\/(directory\/|security\/(?!callback\.ts$)|change-password-dialog\.tsx$)/.test(
      file,
    )
  )
    return 'identity-settings'
  if (file.startsWith('domains/work-items/src/bulk/')) return 'bulk'
  if (file.startsWith('domains/inbox/src/preferences/'))
    return 'inbox-preferences'
  if (/^domains\/work-items\/src\/(import|export)\//.test(file))
    return 'record-files'
  if (
    /^domains\/spaces\/src\/(access|channels|groups|members|settings)\//.test(
      file,
    )
  )
    return 'space-settings'
  return file.split('/')[1]
}
function domainOf(part) {
  if ([...organizationAreas.values()].includes(part)) return 'organization'
  if (part === 'field-settings') return 'project-settings'
  if (part === 'item-workflow') return 'work-items'
  if (part === 'automation' || part === 'automation-events')
    return 'project-settings'
  if (part === 'identity-settings') return 'identity'
  if (part === 'inbox-preferences') return 'inbox'
  if (part === 'record-files' || part === 'bulk') return 'work-items'
  if (part === 'space-settings') return 'spaces'
  return part
}

const root = 'packages/i18n/src/'
export const areas = readdirSync(root + 'texts')
const { shell } = json('tooling/budgets.json')
export const languages = Object.keys(shell.languages)
const groups = Object.keys(shell.later)
const fileOf = (language, group) =>
  language + (group ? '-' + group : '') + '.ts'
export const languageFiles = new Map()
for (const language of languages)
  for (const group of [undefined, ...groups]) {
    const file = root + fileOf(language, group)
    const files = group ? shell.later[group].languages : shell.languages
    if (files[language] !== '../../' + file)
      throw Error('CHUNK_CONFIG expected ' + file + ' in tooling/budgets.json')
    languageFiles.set(file, language)
  }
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

const bodyOf = (textOf, file) => parseSync(file, textOf(file)).program.body
const same = (a, b) => isDeepStrictEqual(a.toSorted(), b.toSorted())

// Each import must reach the default export once, on its own or as a spread.
function joinedIn(textOf, file, language) {
  const body = bodyOf(textOf, file)
  const ending = language ? '/' + language + '.json' : ''
  const imports = body
    .filter(
      (n) =>
        n.type === 'ImportDeclaration' &&
        (!language || n.importKind !== 'type'),
    )
    .filter(
      (n) =>
        n.source.value.startsWith('./texts/') &&
        n.source.value.endsWith(ending),
    )
  if (language) {
    const exported = body.find(
      (n) => n.type === 'ExportDefaultDeclaration',
    )?.declaration
    const value =
      exported?.type === 'TSSatisfiesExpression'
        ? exported.expression
        : exported
    const names =
      value?.type === 'ObjectExpression'
        ? value.properties.map(
            (p) => p.type === 'SpreadElement' && p.argument.name,
          )
        : [value?.name]
    if (
      !names.every(Boolean) ||
      !same(
        names,
        imports.map((n) => n.specifiers[0]?.local.name),
      )
    )
      return []
  }
  return imports.map(({ source: { value } }) =>
    value.slice('./texts/'.length, value.length - ending.length),
  )
}
function grouped(textOf, language) {
  return Object.fromEntries(
    groups.map((group) => [
      group,
      joinedIn(textOf, fileOf(language, group), language),
    ]),
  )
}
export const laterAreas = grouped((file) => read(root + file), 'en')

function waitsFor(textOf, area, group) {
  const file = 'texts/' + area + '/index.ts'
  const body = bodyOf(textOf, file)
  const factory = body
    .find(
      (n) => n.type === 'ImportDeclaration' && n.source.value === '../../later',
    )
    ?.specifiers.find((s) => s.imported?.name === 'createLaterMessages')
    ?.local.name
  const hook = body
    .filter(
      (n) =>
        n.type === 'ExportNamedDeclaration' &&
        n.declaration?.type === 'VariableDeclaration',
    )
    .flatMap((n) => n.declaration.declarations)
    .find((n) => n.id.name === 'useMessages')?.init
  if (group === undefined)
    return !factory && hook?.callee?.name !== 'createLaterMessages'
  return (
    factory &&
    hook?.callee?.name === factory &&
    hook.arguments[0]?.value === group
  )
}

// What is wrong with the way the folders are joined. A folder that is not joined would show
// the names of its texts, and so would one that does not wait for its file.
export function wrongJoins(textOf) {
  const wrong = []
  const check = (ok, message) => ok || wrong.push(message)
  const expected = grouped(textOf, 'en')
  for (const name of languages) {
    const first = joinedIn(textOf, fileOf(name), name)
    const later = name === 'en' ? expected : grouped(textOf, name)
    check(same([...first, ...Object.values(later).flat()], areas), name)
    for (const group of groups)
      check(
        later[group].length && same(later[group], expected[group]),
        name + '-' + group,
      )
  }
  check(same(joinedIn(textOf, 'stories.ts'), areas), 'stories')
  for (const area of areas) {
    const group = groups.find((name) => expected[name].includes(area))
    check(waitsFor(textOf, area, group), area)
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
          ? new Set(users.map(([part]) => domainOf(part))).size < 2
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
