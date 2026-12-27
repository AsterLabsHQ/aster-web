import type { BusinessLine, ProjectSettingsApi } from '../api'
import type { Reading } from '@aster/platform'
import { choiceOf } from '../choices'

export function linesReading(
  api: ProjectSettingsApi,
  projectId: string,
): Reading<readonly BusinessLine[] | null> {
  return {
    kind: 'preview',
    staleTime: 0,
    name: ['project-workflow-lines', projectId],
    read: (signal) => api.listBusinessLines(projectId, signal),
  }
}

export const alternatives = (locale: string) =>
  new Intl.ListFormat(locale, { type: 'disjunction' })

// A rule addresses a routing key, so multiple lines with that key match together.
export function lineChoices(
  lines: readonly BusinessLine[],
  list: Intl.ListFormat,
  retired: (name: string) => string,
) {
  const paths = new Map<string, string>()
  const active = new Map<string, string[]>()
  const inactive = new Map<string, string[]>()
  for (const { id, name, parentId, routingKey, effectiveActive } of lines) {
    const parent = parentId === undefined ? undefined : paths.get(parentId)
    const label = parent === undefined ? name : parent + ' / ' + name
    paths.set(id, label)
    if (routingKey === undefined) continue
    const grouped = effectiveActive ? active : inactive
    const group = grouped.get(routingKey)
    if (group) group.push(label)
    else grouped.set(routingKey, [label])
  }
  const items = [...active].map(([key, names]) =>
    choiceOf(key, list.format(names)),
  )
  const byKey = new Map(items.map((choice) => [choice.id, choice]))
  for (const [key, names] of inactive)
    if (!byKey.has(key))
      byKey.set(key, choiceOf(key, retired(list.format(names))))
  return { items, byKey }
}
