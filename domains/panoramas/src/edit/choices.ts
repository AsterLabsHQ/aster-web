import type { useMessages } from '@aster/i18n/panoramas'
import type { Choice } from '@aster/ui'
import type { Mapping, Project, Source, Space, SourceField } from '../data/api'
import { label, matches } from '../comparisons'
import type { Catalog } from './columns'
import { sourceKey } from './columns'
import { criteriaOf, takesValue } from './filters'

type Translate = ReturnType<typeof useMessages>
export const controls = { size: 'sm', clear: 'X' } as const
export const choice = (id: string, label: string): Choice => ({
  kind: 'option',
  id,
  label,
})
export function optionChoices(field: SourceField) {
  const { options = [] } = field
  const optionsById = new Map(options.map((item) => [item.id, item]))
  return options.map((item) => {
    const path = [item.label]
    let parent = item.parentId
    while (parent !== undefined && path.length <= options.length) {
      const one = optionsById.get(parent)
      if (!one) break
      path.unshift(one.label)
      parent = one.parentId
    }
    return choice(item.id, path.join(' / '))
  })
}

export function namedProjects(
  t: Translate,
  projects: readonly Project[],
  spaces: readonly Space[],
) {
  const bySpace = new Map(spaces.map(({ id, name }) => [id, name]))
  const names = new Set<string>()
  const duplicate = new Set<string>()
  for (const { name } of projects) {
    if (names.has(name)) duplicate.add(name)
    names.add(name)
  }
  return projects.map((project) => {
    const space = bySpace.get(project.spaceId)
    const name = project.name
    return space !== undefined && duplicate.has(name)
      ? { ...project, name: t('panoProjectIn', { name, space }) }
      : project
  })
}

export function filterSummary(
  t: Translate,
  locale: string,
  catalog: Catalog,
  source: Source,
) {
  if (source.unavailable === true) return t('panoFilterWithheld')
  const type = catalog.get(sourceKey(source))
  if (!source.filter || !type) return undefined
  const criteria = criteriaOf(type, source.filter)
  if (!criteria) return t('panoFilterKept')
  const parts = criteria.rows.map(({ fieldId, op, input }) => {
    const field = type.fields.find((one) => one.id === fieldId)
    if (!field) return t('panoMissingField')
    const name = field.name
    const comparison = t(label(op))
    if (!takesValue(op)) return t('panoPresence', { name, comparison })
    const value =
      field.kind === 'boolean'
        ? t(input === 'true' ? 'itemsYes' : 'itemsNo')
        : field.kind === 'select' || field.kind === 'multi_select'
          ? optionChoices(field).find((one) => one.id === input)?.label
          : input
    return value === undefined
      ? t('panoFilterKept')
      : t('panoPredicate', { name, comparison, value })
  })
  return new Intl.ListFormat(locale, {
    type: criteria.match === 'all' ? 'conjunction' : 'disjunction',
  }).format(parts)
}

export function sourceName(
  t: Translate,
  projects: readonly Project[],
  catalog: Catalog,
  source: Source,
) {
  const project = projects.find((one) => one.id === source.projectId)
  const type = catalog.get(sourceKey(source))
  return project && type
    ? t('panoSourceName', { project: project.name, type: type.name })
    : t('panoMissingType')
}

export function mappingSummary(
  t: Translate,
  projects: readonly Project[],
  catalog: Catalog,
  mappings: readonly Mapping[] | undefined,
) {
  return mappings
    ?.map((mapping) => {
      const source = sourceName(t, projects, catalog, mapping)
      const field = catalog
        .get(sourceKey(mapping))
        ?.fields.find(({ id }) => id === mapping.fieldId)
      return field
        ? t('panoMapsTo', { source, field: field.name })
        : t('panoMissingField')
    })
    .join(' · ')
}

export function visibilityChoices(t: Translate, space: Space | undefined) {
  return [
    { value: 'private', label: t('panoPrivate') },
    {
      value: 'shared',
      label: t('panoShared'),
      ...(space?.role !== 'admin' && { unavailable: t('panoAdminsShare') }),
    },
  ] as const
}

export function matchChoices(t: Translate) {
  return matches.map(([value, text]) => ({ value, label: t(text) }))
}

export function scopeChoices(t: Translate) {
  return [
    { value: 'condition', label: t('panoCondition') },
    {
      value: 'fixed',
      label: t('panoFixed'),
      description: t('panoFixedStartsEmpty'),
    },
  ] as const
}
