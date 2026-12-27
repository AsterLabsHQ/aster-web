import { useMessages } from '@aster/i18n/work-items'
import { useAnswer, useKept, useOnScreen, type Reading } from '@aster/platform'
import { useToast } from '@aster/ui'
import { useEffect, useState } from 'react'
import {
  running,
  type ExportApi,
  type ExportJob,
  type ExportInput,
} from './api'
import { exportMessage } from './text'

const interval = 3000
function history(
  api: ExportApi,
  projectId: string,
): Reading<readonly ExportJob[] | string> {
  return {
    kind: 'detail',
    name: ['exports', projectId],
    staleTime: 0,
    read: (signal) => api.list(projectId, signal),
  }
}
function same<T>(value: T) {
  return value
}

type WatchProps = {
  api: ExportApi
  projectId: string
  id: string
  finish: () => void
}

function detail(
  api: ExportApi,
  projectId: string,
  id: string,
): Reading<ExportJob | string> {
  return {
    kind: 'detail',
    name: ['export', projectId, id],
    staleTime: Infinity,
    read: (signal) => api.read(projectId, id, signal),
  }
}
export function useCancel(state: ReturnType<typeof useExport>, id: string) {
  const kept = useKept(detail(state.api, state.projectId, id))
  return () => state.cancel(id, (job) => kept.change(() => job))
}
export function useProgress(
  api: ExportApi,
  projectId: string,
  id: string,
  watch = false,
) {
  const answer = useAnswer({
    ...detail(api, projectId, id),
    every: watch ? interval : 0,
    select: same,
  })
  return answer.state === 'ready' ? answer.value : undefined
}

// The frame keeps this observer mounted even when the list route has gone away.
function Watch({ api, projectId, id, finish }: WatchProps) {
  const t = useMessages()
  const toast = useToast()
  const kept = useKept(history(api, projectId))
  const result = useProgress(api, projectId, id, true)
  useEffect(() => {
    if (
      !result ||
      result === 'connection' ||
      (typeof result !== 'string' && running(result))
    )
      return
    finish()
    void kept.refresh()
    if (typeof result === 'string' || result.status === 'failed') {
      toast.show({
        tone: 'destructive',
        title: t(
          exportMessage(
            typeof result === 'string' ? result : (result.errorCode ?? ''),
          ),
        ),
      })
    } else if (result.status === 'ready') {
      toast.show({
        tone: 'success',
        title: t('exportReady'),
        action: {
          label: t('exportDownload'),
          onSelect: () => {
            void api.download(projectId, id).then((reason) => {
              if (reason)
                toast.show({
                  tone: 'destructive',
                  title: t(exportMessage(reason)),
                })
            })
          },
        },
      })
    }
  }, [api, finish, id, kept, projectId, result, t, toast])
  return null
}

export function useExport(projectId: string, api: ExportApi) {
  const shown = useOnScreen()
  const t = useMessages()
  const toast = useToast()
  const [sending, setSending] = useState(false)
  const [pending, setPending] = useState<string>()
  const [error, setError] = useState<string>()
  const [created, setCreated] = useState<ExportJob>()
  const [poll, setPoll] = useState(false)
  const reading = history(api, projectId)
  const kept = useKept(reading)
  const answer = useAnswer({
    ...reading,
    every: poll ? interval : 0,
    select: same,
  })
  const value = answer.state === 'ready' ? answer.value : undefined
  const jobs = typeof value === 'string' ? [] : (value ?? [])
  const other = jobs.some((job) => job.id !== created?.id && running(job))
  if (value !== 'connection' && poll !== other) setPoll(other)
  function retry() {
    void kept.refresh()
  }
  async function submit(input: ExportInput) {
    if (sending) return
    setSending(true)
    setError(undefined)
    const result = await api.create(projectId, input)
    if (typeof result === 'string') {
      if (shown()) setError(result)
      else toast.show({ tone: 'destructive', title: t(exportMessage(result)) })
    } else {
      api.watch(result.id, (finish) => (
        <Watch api={api} projectId={projectId} id={result.id} finish={finish} />
      ))
      setCreated(result)
      retry()
    }
    setSending(false)
  }
  async function act(
    id: string,
    action: 'cancel' | 'download',
    confirmed?: (job: ExportJob) => void,
  ) {
    if (pending) return
    setPending(id)
    setError(undefined)
    const result =
      action === 'cancel'
        ? await api.cancel(projectId, id)
        : await api.download(projectId, id)
    if (typeof result === 'string') {
      if (shown()) setError(result)
      else toast.show({ tone: 'destructive', title: t(exportMessage(result)) })
    }
    if (result && typeof result !== 'string') {
      confirmed?.(result)
      if (created?.id === id) setCreated(result)
    }
    if (action === 'cancel' || result === 'gone') retry()
    setPending(undefined)
  }
  return {
    api,
    projectId,
    jobs,
    historyError: typeof value === 'string' || answer.state === 'failed',
    loading: answer.state === 'loading',
    error:
      error ??
      (typeof value === 'string'
        ? value
        : answer.state === 'failed'
          ? 'connection'
          : undefined),
    retry,
    sending,
    submit: (input: ExportInput) => void submit(input),
    pending,
    cancel: (id: string, confirmed: (job: ExportJob) => void) =>
      void act(id, 'cancel', confirmed),
    download: (id: string) => void act(id, 'download'),
    current: created,
  }
}
