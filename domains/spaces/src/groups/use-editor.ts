import {
  useAnswer,
  useKept,
  useOnScreen,
  useRefresh,
  type Reading,
} from '@aster/platform'
import { useState } from 'react'
import type { Directory, GroupRefusal, Saved, SpaceGroupsApi } from './api'
import { grantsReading, groupReading } from './data'
import { grantRequest, groupRequest, mergeGrants, mergeGroup } from './form'

type Problem = GroupRefusal | 'required' | 'reload'
type Edit<Value> = { readonly base: Value; readonly draft: Value }

function useEditor<Value extends object>(
  reading: Reading<Value>,
  merge: (base: Value, draft: Value, latest: Value) => Value,
  write: (draft: Value) => Saved,
  onSaved: () => void,
) {
  const answer = useAnswer({ ...reading, select: (value) => value })
  const kept = useKept(reading)
  const refresh = useRefresh()
  const present = useOnScreen()
  const [pending, setPending] = useState(false)
  const [edit, setEdit] = useState<Edit<Value>>()
  const [failure, setFailure] = useState<{ reason: Problem }>()
  const [initialFocus] = useState({})
  const initial = answer.state === 'ready' ? answer.value : undefined
  const base = edit?.base ?? initial
  const draft = edit?.draft ?? initial

  function change(fields: Partial<Value>) {
    if (!base || !draft || pending) return
    setEdit({ base, draft: { ...draft, ...fields } })
    if (failure?.reason !== 'reload') setFailure(undefined)
  }

  async function reload() {
    if (!base || !draft) return
    setPending(true)
    const latest = await kept.read()
    if (!present()) return
    if (latest) {
      setEdit({ base: latest, draft: merge(base, draft, latest) })
      setFailure({ reason: 'stale' })
    } else setFailure({ reason: 'reload' })
    setPending(false)
  }

  async function save() {
    if (pending || !draft || failure?.reason === 'reload' || !present()) return
    setPending(true)
    setFailure(undefined)
    const refusal = await write(draft)
    if (!refusal) {
      // A grant can change the caller's own access and the active members in other views.
      await refresh()
      if (present()) onSaved()
      return
    }
    if (!present()) return
    if (refusal === 'stale') {
      await reload()
      return
    }
    setFailure({ reason: refusal })
    setPending(false)
  }

  return {
    answer,
    base,
    draft,
    pending,
    initialFocus,
    failure,
    blocked: !draft || failure?.reason === 'reload',
    reject: (reason: Problem) => {
      setFailure({ reason })
    },
    change,
    save,
    reload,
  }
}

export function useGroupEditor(
  api: SpaceGroupsApi,
  id: string | undefined,
  onSaved: () => void,
) {
  return useEditor(
    groupReading(api, id),
    mergeGroup,
    (draft) => {
      const request = groupRequest(draft)
      return request.kind === 'create'
        ? api.create(request.body)
        : api.update(request.id, request.body)
    },
    onSaved,
  )
}

export function useGrantEditor(
  api: SpaceGroupsApi,
  directory: Directory,
  onSaved: () => void,
) {
  return useEditor(
    grantsReading(api, directory),
    mergeGrants,
    (draft) => api.replace(grantRequest(draft)),
    onSaved,
  )
}
