import { useMessages } from '@aster/i18n/work-items'
import { useAnswer, useOnScreen, useRefreshOf } from '@aster/platform'
import { useToast } from '@aster/ui'
import { useState } from 'react'
import { kindOf } from '../fields'
import { formPlace, useFileDesk } from '../files/use-desk'
import { fieldPrefix } from '../record/definition'
import type { CommandDialogProps } from '../record/commands'
import { historyName } from '../record/use-record'
import { useFieldForm } from '../use-field-form'
import type { TypePreview, TypeRefusal } from './api'
import {
  confirmation,
  previewInput,
  questions,
  remap,
  type Choices,
} from './preview'
import { refusalText } from './texts'

export function useChangeType({
  item: { api, place, queue, onChanged },
  detail,
  project,
  dialog,
}: CommandDialogProps) {
  const t = useMessages()
  const refresh = useRefreshOf()
  const toast = useToast()
  const shown = useOnScreen()
  const { projectId, recordId } = place
  const desk = useFileDesk(api.files, projectId)
  const { record } = detail
  const types = project.types.filter(({ id }) => id !== record.typeId)
  const [target, setTarget] = useState('')
  const type = types.find(({ id }) => id === target)
  const allowed = detail.lifecycleActions.includes('changeType')
  const [choices, setChoices] = useState<Choices>({})
  const [version, setVersion] = useState(0)
  const [last, setLast] = useState<TypePreview>()
  const [clearing, setClearing] = useState<string>()
  const [busy, setBusy] = useState(false)
  const [refusal, setRefusal] = useState<TypeRefusal>()
  const [initialRevision] = useState(record.revision)
  const formAnswer = useAnswer({
    kind: 'preview',
    name: ['change-form', projectId, target],
    staleTime: Infinity,
    read: async (signal) =>
      type ? api.readCreateForm(projectId, type.id, signal) : null,
    select: (value) => value,
  })
  const form = formAnswer.state === 'ready' ? formAnswer.value : null
  const entry = useFieldForm(undefined, (values) =>
    allowed && form && type && last
      ? questions(form, type, last, values, clearing)
      : [],
  )
  const changed = entry.changed()
  function problem(field: (typeof entry.fields)[number]) {
    return entry.edits.has(field.id)
      ? kindOf(field.type).problem(changed.get(field.id), field, t)
      : undefined
  }
  const invalid = entry.fields.some((field) => problem(field) !== undefined)
  const input =
    type && form && allowed && !invalid
      ? previewInput(type, record.revision, choices, form, changed)
      : undefined

  // A new input stops observing the previous request. The last result keeps
  // the editors mounted while a new one loads, but never authorizes a write.
  const answer = useAnswer({
    kind: 'preview',
    name: ['change-type', projectId, recordId, input, version],
    staleTime: Infinity,
    read: async (signal) => {
      if (!input) return null
      const result = await api.previewType(place, input, signal)
      if (result === 'stale' && !signal.aborted && shown())
        await queue.kept.read()
      return { input, result }
    },
    select: (value) => value,
  })
  const current = answer.state === 'ready' ? answer.value : null
  const preview =
    current && typeof current.result === 'object' && 'action' in current.result
      ? current.result
      : undefined
  if (preview && last !== preview) {
    setLast(preview)
    setClearing(undefined)
  }
  const commit =
    current && preview && input
      ? confirmation(current.input, preview)
      : undefined
  const loading =
    type !== undefined &&
    (formAnswer.state === 'loading' ||
      (input !== undefined && answer.state === 'loading'))
  const unavailable =
    (allowed && type ? last : undefined)?.missingFieldIds.filter(
      (id) => !entry.fields.some((field) => field.id === fieldPrefix + id),
    ) ?? []
  const retry = () => {
    setRefusal(undefined)
    setVersion((previous) => previous + 1)
  }
  function choose(next: Choices) {
    retry()
    setChoices(next)
  }
  function selectType(id: string) {
    if (id === target) return
    desk.dispose()
    entry.clear()
    setLast(undefined)
    setClearing(undefined)
    choose({})
    setTarget(id)
  }
  async function submit() {
    if (!commit || busy || !entry.accept()) return
    setBusy(true)
    setRefusal(undefined)
    const result = await queue.submit(async (now) => {
      if (
        now.record.revision !== commit.expectedRevision ||
        !now.lifecycleActions.includes('changeType')
      )
        return 'stale' as const
      const receipt = await api.changeType(place, commit)
      if (typeof receipt === 'string' || 'issue' in receipt) return receipt
      queue.row.move(undefined)
      for (const { id } of entry.fields) desk.take(formPlace(id))
      if (queue.kept.get() === undefined) return
      onChanged?.()
      void refresh({ kind: 'detail', name: historyName(place) })
      void refresh({ kind: 'detail', name: ['nodes', projectId, recordId] })
      void refresh({ kind: 'detail', name: ['links', projectId, recordId] })
      // A new type needs its own form. The snapshot cannot replace that form.
      const latest = await queue.kept.read()
      if (latest === undefined && shown()) {
        toast.show({
          tone: 'destructive',
          title: t('recordNotLoaded'),
          action: {
            label: t('drawerRetry'),
            onSelect: () => {
              void queue.kept.refresh()
            },
          },
        })
      }
      return
    })
    if (!shown()) return
    if (result === undefined) {
      dialog.onClose()
      return
    }
    if (result === 'stale') await queue.kept.read()
    if (
      result === 'stalePreview' ||
      (result === 'stale' &&
        queue.kept.get()?.record.revision === commit.expectedRevision)
    )
      retry()
    setRefusal(result)
    setBusy(false)
  }
  function error() {
    if (!allowed) return t('recordForbidden')
    if (types.length === 0) return t('changeTypeNone')
    if (formAnswer.state === 'failed') return t('createNotLoaded')
    if (answer.state === 'failed') return t('recordFailed')
    if (
      current &&
      !preview &&
      (typeof current.result === 'string' || 'issue' in current.result)
    )
      return t(refusalText(current.result))
    if (refusal) return t(refusalText(refusal))
    if (record.revision !== initialRevision) return t('changeTypeUpdated')
    return
  }
  return {
    desk,
    types,
    type,
    form,
    entry,
    problem,
    preview: type && allowed ? last : undefined,
    selected: preview ?? choices,
    choices,
    busy,
    loading,
    unavailable,
    input,
    selectType,
    submit,
    error: error(),
    blocked: !commit || loading,
    retry:
      formAnswer.state === 'failed'
        ? formAnswer.onRetry
        : answer.state === 'failed' || (current && !preview)
          ? retry
          : undefined,
    setWorkflow: (targetWorkflowId: string) =>
      choose({
        targetWorkflowId,
        ...(choices.fieldMappings && { fieldMappings: choices.fieldMappings }),
      }),
    setStatus: (targetStatusId: string) =>
      choose({ ...choices, targetStatusId }),
    setMapping: (source: string, destination: string) =>
      choose({
        ...choices,
        fieldMappings: remap(choices.fieldMappings ?? [], source, destination),
      }),
    change: (id: string, value: Parameters<typeof entry.change>[1]) => {
      retry()
      setClearing(value === undefined ? id : undefined)
      entry.change(id, value)
    },
  }
}
