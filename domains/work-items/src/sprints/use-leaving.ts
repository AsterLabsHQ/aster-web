import { useMessages } from '@aster/i18n/work-items'
import { useAnswer, useOnScreen } from '@aster/platform'
import { useToast } from '@aster/ui'
import { useId, useState } from 'react'
import type { RecordPlace } from '../record/api'
import type { SprintsApi } from './api'
import { sprintRefusalText, stateText } from './texts'

const nowhere = 'none'

// What a person decides on who takes the unfinished items out of a sprint, and doing it.
export function useLeaving(
  api: SprintsApi,
  place: RecordPlace,
  { onMoved, onDone }: { onMoved: () => Promise<void>; onDone: () => void },
) {
  const t = useMessages()
  const { show } = useToast()
  const isOnScreen = useOnScreen()
  // Read for this dialog, together with its revision. Another try reads it again.
  const dialog = useId()
  const [attempt, setAttempt] = useState(0)
  const answer = useAnswer({
    kind: 'detail',
    name: ['sprint-leaving', place.projectId, place.recordId, dialog, attempt],
    staleTime: Number.POSITIVE_INFINITY,
    read: (signal) => api.leaving(place, signal),
    select: (value) => value,
  })
  const [chosen, setChosen] = useState<string>()
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string>()
  const leaving = answer.state === 'ready' ? answer.value : undefined
  const targets = leaving?.targets ?? []
  // Mostly things go on in the next sprint. A choice stays as long as it exists.
  const target =
    chosen === nowhere || targets.some(({ id }) => id === chosen)
      ? chosen
      : (targets.find(({ state }) => state === 'planned') ?? targets.at(0))?.id

  async function move() {
    if (!leaving) return
    setPending(true)
    setError(undefined)
    const result = await api.moveUnfinished(
      place,
      leaving.revision,
      target === nowhere ? undefined : target,
    )
    await onMoved()
    if (typeof result === 'string') {
      const text = sprintRefusalText(t, result)
      if (!isOnScreen())
        show({ tone: 'destructive', title: t('sprintNotMoved'), detail: text })
      setError(text)
      setPending(false)
      setAttempt(attempt + 1)
      return
    }
    const { moved, skipped } = result
    show({
      tone: skipped > 0 ? 'destructive' : 'success',
      title: t('sprintMoved', { count: moved }),
      ...(skipped > 0 && { detail: t('sprintSkipped', { count: skipped }) }),
    })
    onDone()
  }
  return {
    move,
    pending,
    ready: leaving !== undefined,
    loading: answer.state === 'loading',
    unfinished: leaving?.unfinished ?? 0,
    error: answer.state === 'failed' ? t('sprintFailed') : error,
    target: target ?? nowhere,
    setTarget: setChosen,
    options: [
      ...targets.map(({ id, title, state }) => ({
        value: id,
        label: t('sprintTargetOption', { title, state: stateText(t, state) }),
      })),
      { value: nowhere, label: t('sprintNowhere') },
    ],
  }
}
