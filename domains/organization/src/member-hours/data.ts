import {
  useAnswer,
  useKept,
  useOnScreen,
  useQueue,
  type Reading,
} from '@aster/platform'
import { useId, useState } from 'react'
import { durationText } from '../duration'
import type { HoursRefusal, MemberHoursApi, Snapshot } from './api'
import {
  beginHours,
  hoursRequest,
  periodLimit,
  reviewHours,
  type HoursEdit,
  type Period,
} from './form'

function directory(api: MemberHoursApi) {
  return {
    kind: 'preview',
    name: ['hours-members'],
    staleTime: 0,
    read: api.members,
  } as const
}

export function useHoursMembers(api: MemberHoursApi) {
  return useAnswer({
    ...directory(api),
    select: (members) =>
      members?.map(({ id, name, kind }) => ({
        id,
        label: name,
        kind: 'person' as const,
        agent: kind === 'agent',
      })) ?? null,
  })
}

type Failure = Extract<HoursRefusal, 'failed' | 'invalid'> | 'reload'

export function useHoursEditor(
  api: MemberHoursApi,
  id: string,
  onSaved: () => void,
) {
  const source: Reading<Snapshot | null> = {
    kind: 'preview',
    name: ['member-hours', id, useId()],
    staleTime: Infinity,
    read: (signal) => api.read(id, signal),
  }
  const answer = useAnswer({ ...source, select: (value) => value })
  const kept = useKept(source)
  const members = useKept(directory(api))
  const here = useOnScreen()
  const enqueue = useQueue()
  const [edit, setEdit] = useState<HoursEdit>()
  const [pending, setPending] = useState(false)
  const [failure, setFailure] = useState<Failure>()
  const [firstFocus, focusFirst] = useState({})
  const [dailyFocus, focusDaily] = useState<object>()
  const [panel, setPanel] = useState<{ id: number; field: 'dates' | 'hours' }>()
  const initial = answer.state === 'ready' ? answer.value : undefined
  const form = initial && (edit ?? beginHours(initial))
  const request = form ? hoursRequest(form) : undefined
  const problem = request && 'problem' in request ? request.problem : undefined
  const unchanged =
    request !== undefined && 'body' in request && request.unchanged
  const blocked = !form || failure === 'reload' || unchanged

  function change(patch: Partial<HoursEdit>) {
    if (!form || pending) return
    setEdit({ ...form, ...patch })
    if (failure !== 'reload') setFailure(undefined)
  }

  function add() {
    if (!form || pending || form.periods.length >= periodLimit) return
    const key = form.next
    change({
      periods: [
        ...form.periods,
        { id: key, start: undefined, end: undefined, hours: durationText(0) },
      ],
      next: key + 1,
    })
    setPanel({ id: key, field: 'dates' })
  }

  function update(row: Period) {
    if (!form) return
    change({
      periods: form.periods.map((one) => (one.id === row.id ? row : one)),
    })
  }

  function remove(key: number) {
    if (!form || pending) return
    change({ periods: form.periods.filter((one) => one.id !== key) })
    if (panel?.id === key) setPanel(undefined)
  }

  async function reload() {
    if (!form || !here()) return
    setPending(true)
    const latest = await kept.read()
    if (!here()) return
    setPending(false)
    if (latest === undefined) {
      setFailure('reload')
      return
    }
    if (latest === null) {
      void members.refresh()
      return
    }
    setEdit(reviewHours(form, latest))
    setFailure(undefined)
    setPanel(undefined)
    focusFirst({})
  }

  async function save() {
    if (!form || !request || pending || blocked || !here()) return
    if ('problem' in request) {
      const issue = request.problem
      if ('id' in issue)
        setPanel({
          id: issue.id,
          field: issue.reason === 'hours' ? 'hours' : 'dates',
        })
      else if (issue.reason === 'daily') focusDaily({})
      return
    }
    setPending(true)
    setFailure(undefined)
    const result = await enqueue(async () => {
      if (!here()) return 'failed' as const
      return api.replace(id, request.body)
    })
    if (!here()) return
    if (typeof result !== 'string') {
      onSaved()
      return
    }
    if (result === 'stale') {
      await reload()
      return
    }
    setPending(false)
    if (result === 'forbidden' || result === 'gone') {
      kept.change(() => null)
      void members.refresh()
      return
    }
    setFailure(result)
  }

  return {
    answer,
    form,
    pending,
    failure,
    problem,
    blocked,
    unchanged,
    firstFocus,
    dailyFocus,
    panel,
    toggle: (key: number) => {
      if (!pending)
        setPanel(panel?.id === key ? undefined : { id: key, field: 'dates' })
    },
    change,
    add,
    update,
    remove,
    reload,
    save,
  }
}
