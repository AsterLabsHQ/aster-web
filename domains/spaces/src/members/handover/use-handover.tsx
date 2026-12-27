import {
  useAnswer,
  useKept,
  useOnScreen,
  useQueue,
  useRefreshOf,
} from '@aster/platform'
import { useId, useState } from 'react'
import {
  membersReading,
  projectGroup,
  type MembersApi,
} from '../../data/members'
import type { Workspace } from '../../data/places'
import type { HandoverApi, Refusal, Selection } from './api'
import { Watch, type WatchProps } from './progress'
import {
  confirm,
  fieldsError,
  kinds,
  selection,
  successors,
  type Draft,
  type Source,
  type Submitted,
} from './selection'

export type Task = {
  readonly api: HandoverApi
  readonly members: MembersApi
  readonly member: Source
  readonly inspect: WatchProps['inspect']
  readonly initial?: Submitted
}

export function useHandover(
  { api, member, members, inspect, initial }: Task,
  workspace: Workspace,
) {
  const projectId = workspace.project.id
  const visible = useOnScreen()
  const enqueue = useQueue()
  const refresh = useRefreshOf()
  const opening = useId()
  const membership = membersReading(projectGroup(members, workspace))
  const kept = useKept(membership)
  const directory = useAnswer({ ...membership, select: (value) => value })
  const people = directory.state === 'ready' ? directory.value : []
  const available = successors(people, member.id)
  const present = people.some(
    (one) => one.id === member.id && one.kind === 'human',
  )
  const [draft, edit] = useState<Draft>(
    initial?.draft ?? { successor: null, kinds, types: [] },
  )
  const [input, setInput] = useState<Selection>()
  const [version, setVersion] = useState(0)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<Refusal>()
  const [job, setJob] = useState(initial)
  const invalid = fieldsError(draft, available, workspace.types)
  const next = present && !invalid ? selection(member.id, draft) : undefined
  function recheck(refused: Refusal) {
    if (refused === 'members') void kept.refresh()
    if (refused === 'forbidden' || refused === 'gone' || refused === 'types')
      void refresh({ kind: 'metadata', name: ['workspace', projectId] })
  }
  const answer = useAnswer({
    kind: 'preview',
    name: ['member-handover', projectId, opening, input, version],
    staleTime: Infinity,
    read: async (signal) => {
      if (!input) return null
      const result = await api.preview(projectId, input, signal)
      if (!signal.aborted && typeof result === 'string') recheck(result)
      return { input, result }
    },
    select: (value) => value,
  })
  // A refused start revokes the old preview before the workspace refresh returns.
  const current =
    answer.state === 'ready' && error !== 'forbidden' && error !== 'gone'
      ? answer.value
      : null
  const preview =
    current && typeof current.result !== 'string' ? current.result : undefined
  const refused =
    current && typeof current.result === 'string' ? current.result : undefined
  const commit =
    current && preview && next ? confirm(current.input, preview) : undefined

  function review(stale = false) {
    setError(stale ? 'changed' : undefined)
    setInput(next)
    setVersion((value) => value + 1)
    setJob(undefined)
  }
  function back() {
    setError(undefined)
    setInput(undefined)
    setJob(undefined)
  }
  function follow(id: string, eligible: number) {
    const submitted = { id, eligible, projectId, member, draft }
    api.watch('handover/' + opening + '/' + String(version), (finish) => (
      <Watch
        api={api}
        job={submitted}
        visible={visible}
        inspect={inspect}
        finish={finish}
      />
    ))
    setInput(undefined)
    setJob(submitted)
  }
  function start() {
    if (!commit || !preview || pending) return
    setPending(true)
    setError(undefined)
    void enqueue(async () => {
      const result = await api.start(projectId, commit)
      if (typeof result === 'string') {
        if (!visible()) return
        if (result === 'changed') review(true)
        else {
          setError(result)
          recheck(result)
        }
      } else follow(result.id, preview.eligibleItems)
      setPending(false)
    })
  }
  return {
    directory,
    available,
    present,
    draft,
    edit,
    input,
    preview,
    job,
    pending,
    start,
    back,
    review: () => {
      review()
    },
    loading: answer.state === 'loading',
    refusal: refused ?? (answer.state === 'failed' ? 'connection' : error),
    canReview: !!next,
    canStart:
      !!commit &&
      (!error ||
        error === 'changed' ||
        error === 'busy' ||
        error === 'connection'),
    invalid,
  }
}
