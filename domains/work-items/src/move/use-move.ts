import { useMessages } from '@aster/i18n/work-items'
import {
  useAnswer,
  useOnScreen,
  useRefreshOf,
  useSendKey,
} from '@aster/platform'
import { useToast } from '@aster/ui'
import { useState } from 'react'
import type { CommandDialogProps } from '../record/commands'
import { useLast } from '../transfer/use-last'
import { usePreview } from '../transfer/use-preview'
import type { MoveInput, MovePreview, MoveRefusal, DroppedOption } from './api'
import { destinationsFor, commitMove, mapField, mapOption } from './preview'
import { refusalText } from './texts'

export function useMove({
  item: { api, place, queue },
  detail,
  dialog,
  project: { projects: available, spaces, linkTo },
}: CommandDialogProps) {
  const t = useMessages()
  const shown = useOnScreen()
  const toast = useToast()
  const refresh = useRefreshOf()
  const { keyFor } = useSendKey(api.newKey)
  const { projectId, recordId } = place
  const { revision } = detail.record
  const allowed = detail.lifecycleActions.includes('archive')
  const [initialRevision] = useState(revision)
  const [choices, setChoices] = useState<MoveInput>({
    targetProjectId: '',
    includeComments: true,
  })
  const [version, setVersion] = useState(0)
  const [configVersion, setConfigVersion] = useState(0)
  const [busy, setBusy] = useState(false)
  const [refusal, setRefusal] = useState<MoveRefusal>()
  const [last, setLast] = useState<MovePreview>()
  const { targetProjectId } = choices
  const destinations = destinationsFor(available, spaces, projectId)
  const projects = destinations.state === 'ready' ? destinations.value : []
  const project = projects.find(({ id }) => id === targetProjectId)
  const input = allowed && project ? choices : undefined
  const typesAnswer = useAnswer({
    kind: 'preview',
    name: ['move-types', targetProjectId, configVersion],
    staleTime: Infinity,
    read: async (signal) =>
      project ? api.moveTypes(targetProjectId, signal) : null,
    select: (value) => value,
  })
  const catalog = typesAnswer.state === 'ready' ? typesAnswer.value : null
  const typesError =
    catalog !== null && (typeof catalog === 'string' || 'issue' in catalog)
      ? catalog
      : undefined
  const types =
    useLast(
      targetProjectId,
      catalog !== null && typeof catalog !== 'string' && !('issue' in catalog)
        ? catalog
        : undefined,
    ) ?? []
  const { answer, current } = usePreview(
    ['move', projectId, recordId, revision],
    input,
    version,
    (sent, signal) => api.previewMove(place, sent, signal),
  )
  const result = current?.result
  const preview =
    typeof result === 'object' && 'canMove' in result ? result : undefined
  if (preview && last !== preview) setLast(preview)
  const typeId = last?.targetType?.id ?? choices.typeId
  const target = types.find(({ id }) => id === typeId)
  const missingType =
    !target &&
    preview?.targetType !== undefined &&
    typesAnswer.state === 'ready'
  const formAnswer = useAnswer({
    kind: 'preview',
    name: ['move-form', targetProjectId, typeId, configVersion],
    staleTime: Infinity,
    read: async (signal) =>
      typeId !== undefined
        ? api.readCreateForm(targetProjectId, typeId, signal)
        : null,
    select: (value) => value,
  })
  const read = formAnswer.state === 'ready' ? formAnswer.value : null
  const form = useLast(
    targetProjectId + '/' + (typeId ?? ''),
    read ?? undefined,
  )
  const commit =
    current &&
    preview?.targetType &&
    input &&
    read &&
    target &&
    target.id === preview.targetType.id
      ? commitMove(current.input, revision, preview)
      : undefined
  const loading =
    destinations.state === 'loading' ||
    (project !== undefined &&
      (typesAnswer.state === 'loading' ||
        answer.state === 'loading' ||
        (typeId !== undefined && formAnswer.state === 'loading')))
  function retry() {
    setVersion((previous) => previous + 1)
    setRefusal(undefined)
  }
  function reload() {
    retry()
    setConfigVersion((previous) => previous + 1)
  }
  function choose(next: MoveInput) {
    retry()
    setChoices(next)
  }
  function selectProject(id: string) {
    if (id === targetProjectId) return
    setLast(undefined)
    choose({ targetProjectId: id, includeComments: choices.includeComments })
  }
  function selectType(id: string) {
    if (id === typeId) return
    setLast(undefined)
    choose({
      targetProjectId,
      typeId: id,
      includeComments: choices.includeComments,
    })
  }
  async function submit() {
    if (!commit || busy || loading || !project) return
    setBusy(true)
    setRefusal(undefined)
    const key = keyFor(commit)
    const receipt = await queue.submit(async (now) => {
      if (
        now.record.revision !== commit.revision ||
        !now.lifecycleActions.includes('archive')
      )
        return 'stale' as const
      const result = await api.move(place, key, commit)
      if (typeof result !== 'string' && !('issue' in result))
        queue.row.move(undefined)
      return result
    })
    if (typeof receipt !== 'string' && !('issue' in receipt)) {
      // Include inactive types in both projects, even outside a list drawer.
      for (const id of [projectId, targetProjectId])
        void refresh({ kind: 'window', name: ['records', id] })
      void queue.kept.refresh()
      if (!shown()) return
      dialog.onClose()
      toast.show({
        tone: 'success',
        title: t('moveDone', { project: project.name }),
      })
      linkTo({ projectId: targetProjectId, recordId: receipt.id })?.onFollow()
      return
    }
    if (!shown()) return
    if (receipt === 'stale') await queue.kept.read()
    if (receipt === 'stalePreview' || receipt === 'stale') reload()
    setRefusal(receipt)
    setBusy(false)
  }
  function error() {
    if (!allowed) return t('recordForbidden')
    if (
      destinations.state === 'failed' ||
      typesAnswer.state === 'failed' ||
      answer.state === 'failed'
    )
      return t('recordFailed')
    if (destinations.state === 'ready' && !projects.length) return t('moveNone')
    if (
      result !== undefined &&
      (typeof result === 'string' || 'issue' in result)
    )
      return t(refusalText(result))
    if (typesError !== undefined) return t(refusalText(typesError))
    if (missingType) return t('transferNoType')
    if (formAnswer.state === 'failed') return t('createNotLoaded')
    if (refusal !== undefined) return t(refusalText(refusal))
    if (initialRevision !== revision) return t('moveUpdated')
    return
  }
  const failed = [destinations, typesAnswer, formAnswer].find(
    ({ state }) => state === 'failed',
  )
  return {
    projects,
    types,
    target,
    choices,
    form,
    busy,
    loading,
    selectProject,
    selectType,
    submit,
    error: error(),
    blocked: !commit || loading,
    preview:
      input && (preview || (answer.state === 'loading' && last))
        ? last
        : undefined,
    retry:
      failed?.state === 'failed'
        ? failed.onRetry
        : typesError !== undefined || missingType
          ? reload
          : answer.state === 'failed' || (current && !preview)
            ? retry
            : undefined,
    setMapping: (source: string, target: string) => {
      choose(mapField(choices, source, target))
    },
    setOption: (option: DroppedOption, target: string) => {
      choose(mapOption(choices, option, target))
    },
    setComments: (includeComments: boolean) => {
      choose({ ...choices, includeComments })
    },
  }
}
