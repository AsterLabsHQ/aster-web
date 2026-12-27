import {
  useAnswer,
  useKept,
  useOnScreen,
  usePages,
  useQueue,
  type Reading,
} from '@aster/platform'
import { useId, useState } from 'react'
import type { SectionProps } from '../section-props'
import type {
  AutomationApi,
  AutomationDefinition,
  Catalog,
  Refusal,
  Rule,
  RuleInput,
  Template,
} from './port'
import type { PreviewTarget } from './trial'

export type Project = {
  readonly projectId: string
  readonly api: AutomationApi
  readonly definition: AutomationDefinition
  readonly links: SectionProps['automation']
  readonly newId: () => string
}

function query({ projectId }: Project, name: readonly unknown[]) {
  return {
    kind: 'preview' as const,
    name: ['automation', projectId, ...name],
    staleTime: 0,
  }
}
function reading<T>(
  project: Project,
  name: readonly unknown[],
  read: Reading<T>['read'],
): Reading<T> {
  return { ...query(project, name), read }
}
const valueOf = <T>(value: T) => value

// A switch always sends the complete revision that was on the screen. Only an
// explicit edit passes through the form's readers and writers.
export function resumeInput({
  revision,
  name,
  installationId,
  trigger,
  conditionMatch,
  conditions,
  actions,
}: Rule): RuleInput {
  return {
    expectedRevision: revision,
    enabled: true,
    name,
    installationId,
    trigger,
    conditionMatch,
    conditions,
    actions,
  }
}

function confirmed(
  actual: Catalog,
  id: string,
  rule: Rule | undefined,
): Catalog {
  const rules = actual.rules.filter((one) => one.id !== id)
  if (rule)
    rules.splice(
      Math.max(
        0,
        actual.rules.findIndex((one) => one.id === id),
      ),
      0,
      rule,
    )
  return { ...actual, rules }
}

export function useCatalog(project: Project) {
  const { api } = project
  const source = reading(project, ['catalog'], api.list)
  const answer = useAnswer({ ...source, select: valueOf })
  const kept = useKept(source)
  const enqueue = useQueue()
  const here = useOnScreen()
  function write(id: string, send: () => Promise<Rule | undefined | Refusal>) {
    return enqueue(async () => {
      if (!here()) return 'failed' as const
      const result = await send()
      if (typeof result !== 'string') {
        kept.change((now) => now && confirmed(now, result?.id ?? id, result))
      } else if (result === 'forbidden') {
        kept.change(() => null)
      }
      if (result !== 'invalid' && result !== 'failed') await kept.refresh()
      return typeof result === 'string' ? result : undefined
    })
  }
  return {
    answer,
    actions: {
      toggle: (rule: Rule) =>
        write(rule.id, () =>
          rule.enabled ? api.pause(rule) : api.put(rule.id, resumeInput(rule)),
        ),
      remove: (rule: Rule) => write(rule.id, () => api.remove(rule)),
      save: (id: string, input: RuleInput) =>
        write(id, () => api.put(id, input)),
      activate: (template: Template, app: string, revision: number) =>
        write('', () => api.activate(template.id, app, revision)),
    },
  }
}

export type Actions = ReturnType<typeof useCatalog>['actions']

export function useWrite() {
  const here = useOnScreen()
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<Refusal>()
  async function submit(
    send: () => Promise<Refusal | undefined>,
    done: () => void,
  ) {
    if (pending) return
    setPending(true)
    setError(undefined)
    const result = await send()
    if (!here()) return
    setPending(false)
    if (result) setError(result)
    else done()
  }
  return {
    pending,
    error,
    submit,
    clear: () => {
      setError(undefined)
    },
  }
}

export function useRule(
  project: Project,
  id: string,
  opening: number | string,
) {
  return useAnswer({
    ...reading(project, ['rule', id, opening], (signal) =>
      project.api.get(id, signal),
    ),
    staleTime: Infinity,
    select: valueOf,
  })
}
export function useMembers(project: Project) {
  return useAnswer({
    ...reading(project, ['members'], project.api.members),
    select: valueOf,
  })
}
export function useLastRun(project: Project, id: string) {
  return useAnswer({
    ...reading(project, ['last', id], (signal) =>
      project.api.runs(id, undefined, signal, 1),
    ),
    select: (page) => page.items.at(0) ?? null,
  })
}
export function useRuns(project: Project, id: string) {
  return usePages({
    ...query(project, ['runs', id]),
    read: (cursor, signal) => project.api.runs(id, cursor, signal),
  })
}
export function useRevision(project: Project, id: string, revision: number) {
  return useAnswer({
    ...reading(project, ['revision', id, revision], (signal) =>
      project.api.revision(id, revision, signal),
    ),
    staleTime: Infinity,
    select: valueOf,
  })
}
export function useItems(project: Project, typeId: string, query: string) {
  const trimmed = query.trim()
  return useAnswer({
    ...reading(project, ['items', typeId, trimmed], (signal) =>
      trimmed
        ? project.api.search(trimmed, typeId, signal)
        : Promise.resolve([]),
    ),
    select: valueOf,
  })
}
export function useEvents(project: Project, id: string) {
  return usePages({
    ...query(project, ['events', id]),
    read: (cursor, signal) => project.api.events(id, cursor, signal),
  })
}
export function usePreview(
  project: Project,
  rule: Rule,
  target: PreviewTarget,
) {
  const trial = useId()
  return useAnswer({
    ...reading(
      project,
      ['trial', rule.id, rule.revision, target, trial],
      (signal) => project.api.preview(rule, target, signal),
    ),
    staleTime: Infinity,
    select: valueOf,
  })
}
