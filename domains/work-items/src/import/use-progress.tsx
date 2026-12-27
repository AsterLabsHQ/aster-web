import { useMessages } from '@aster/i18n/record-files'
import {
  useKept,
  useOnScreen,
  useRefreshOf,
  type Reading,
} from '@aster/platform'
import { useToast } from '@aster/ui'
import { useEffect } from 'react'
import { useBackgroundJob } from '../records/use-background-job'
import type { ImportApi, ImportSession } from './api'
import { running } from './model'
import { reason, resultTitle } from './text'

function detail(
  api: ImportApi,
  { projectId, id }: ImportSession,
): Reading<ImportSession | string> {
  return {
    kind: 'detail',
    name: ['import', projectId, id],
    staleTime: Infinity,
    read: (signal) => api.read(projectId, id, signal),
  }
}

type WatchProps = {
  api: ImportApi
  session: ImportSession
  visible: () => boolean
  finish: () => void
}
function Watch({ api, session, visible, finish }: WatchProps) {
  const t = useMessages()
  const toast = useToast()
  const refresh = useRefreshOf()
  const answer = useBackgroundJob(detail(api, session), true)
  const result = answer.state === 'ready' ? answer.value : undefined
  useEffect(() => {
    if (
      result === undefined ||
      result === 'connection' ||
      (typeof result !== 'string' && running(result))
    )
      return
    finish()
    void refresh({ kind: 'window', name: ['records', session.projectId] })
    if (visible()) return
    if (typeof result === 'string')
      toast.show({ title: t(reason(result)), tone: 'destructive' })
    else
      toast.show({
        title: t(resultTitle(result)),
        tone:
          result.status === 'succeeded'
            ? 'success'
            : result.status === 'failed'
              ? 'destructive'
              : 'warning',
      })
  }, [finish, refresh, result, session.projectId, t, toast, visible])
  return null
}

export function useWatchImport(api: ImportApi) {
  const shown = useOnScreen()
  return {
    watch: (session: ImportSession) => {
      api.watch('import/' + session.id, (finish) => (
        <Watch api={api} session={session} visible={shown} finish={finish} />
      ))
    },
  }
}

export function useProgress(api: ImportApi, session: ImportSession) {
  const reading = detail(api, session)
  const kept = useKept(reading)
  const answer = useBackgroundJob(reading, false)
  const latest = answer.state === 'ready' ? answer.value : undefined
  async function cancel() {
    const result = await api.cancel(session.projectId, session.id)
    if (typeof result === 'string') return result
    kept.change(() => result)
    void kept.refresh()
    return
  }
  return {
    current: typeof latest === 'string' ? undefined : latest,
    error:
      typeof latest === 'string'
        ? latest
        : answer.state === 'failed'
          ? 'connection'
          : undefined,
    cancel,
  }
}
