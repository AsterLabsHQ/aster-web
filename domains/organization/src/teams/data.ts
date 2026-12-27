import {
  useAnswer,
  useKept,
  useOnScreen,
  useQueue,
  type CancellationSignal,
  type Reading,
} from '@aster/platform'
import { useState } from 'react'
import type {
  Directory,
  PlanningTeamsApi,
  Team,
  TeamRefusal,
  TeamSummary,
} from './api'
import {
  orderedTeams,
  reviewTeam,
  teamDraft,
  teamProblem,
  teamRequest,
  type TeamDraft,
} from './form'

function listReading(
  api: PlanningTeamsApi,
): Reading<readonly TeamSummary[] | null> {
  return {
    kind: 'preview',
    name: ['planning-teams'],
    staleTime: 0,
    read: api.list,
  }
}

export function useTeams(api: PlanningTeamsApi, locale: string) {
  return useAnswer({
    ...listReading(api),
    select: (teams) => teams && orderedTeams(teams, locale),
  })
}

type Snapshot = {
  readonly team: Team | undefined
  readonly directory: Directory
}

async function readSnapshot(
  api: PlanningTeamsApi,
  id: string | undefined,
  signal: CancellationSignal,
  mask: () => void,
): Promise<Snapshot | null> {
  function checked<T>(value: T) {
    if (value === null && !signal.aborted) mask()
    return value
  }
  const [team, members, departments, spaces] = await Promise.all([
    id === undefined ? undefined : api.team(id, signal).then(checked),
    api.members(signal).then(checked),
    api.departments(signal).then(checked),
    api.spaces(signal).then(checked),
  ])
  if (team === null || !members || !departments || !spaces) return null
  return { team, directory: { members, departments, spaces } }
}

export type Problem =
  TeamRefusal | NonNullable<ReturnType<typeof teamProblem>> | 'reload'
type Edit = {
  readonly draft: TeamDraft
  readonly base: Team | undefined
  readonly review: boolean
}

export function useTeamEditor(
  api: PlanningTeamsApi,
  id: string | undefined,
  opening: number,
  onSaved: () => void,
) {
  const list = useKept(listReading(api))
  function mask() {
    list.change(() => null)
  }
  const source: Reading<Snapshot | null> = {
    kind: 'preview',
    name: ['planning-team', id, opening],
    staleTime: Infinity,
    read: (signal) => readSnapshot(api, id, signal, mask),
  }
  const answer = useAnswer({ ...source, select: (value) => value })
  const kept = useKept(source)
  const here = useOnScreen()
  const enqueue = useQueue()
  const [edit, setEdit] = useState<Edit>()
  const [pending, setPending] = useState(false)
  const [failure, setFailure] = useState<{ reason: Problem }>()
  const [firstFocus] = useState({})
  const initial = answer.state === 'ready' ? answer.value : undefined
  const form =
    initial &&
    (edit ?? {
      base: initial.team,
      draft: teamDraft(initial.team),
      review: false,
    })
  const blocked =
    !form || failure?.reason === 'reload' || failure?.reason === 'gone'

  function change(patch: Partial<TeamDraft>) {
    if (!form || pending) return
    setEdit({ ...form, draft: { ...form.draft, ...patch } })
    if (!blocked) setFailure(undefined)
  }

  async function reload() {
    if (!form?.base || !here()) return
    setPending(true)
    const latest = await kept.read()
    if (!here()) return
    if (latest?.team) {
      const draft = reviewTeam(form.base, form.draft, latest.team)
      setEdit({ base: latest.team, draft, review: true })
      setFailure(undefined)
    } else setFailure({ reason: 'reload' })
    setPending(false)
  }

  async function save() {
    if (pending || blocked || !here()) return
    const request = teamRequest(form.draft, form.base)
    setPending(true)
    setFailure(undefined)
    const result = await enqueue(async () => {
      if (!here()) return 'failed' as const
      return request.kind === 'create'
        ? api.create(request.body)
        : api.update(request.id, request.body)
    })
    if (!here()) return
    if (typeof result !== 'string') {
      const { id, name, visibility, active, revision } = result
      list.change(
        (rows) =>
          rows && [
            ...rows.filter((row) => row.id !== id),
            { id, name, visibility, active, revision },
          ],
      )
      void list.refresh()
      onSaved()
      return
    }
    if (result === 'forbidden') {
      mask()
      return
    }
    if (result === 'stale' && form.base) {
      void list.refresh()
      await reload()
      return
    }
    if (result === 'gone' || result === 'failed') void list.refresh()
    setPending(false)
    setFailure({ reason: result })
  }

  return {
    answer,
    directory: initial?.directory,
    form,
    firstFocus,
    blocked,
    pending,
    failure,
    change,
    reject: (reason: Problem) => {
      setFailure({ reason })
    },
    save,
    reload,
  }
}
