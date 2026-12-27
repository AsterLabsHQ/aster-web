import { useKept, useOnScreen } from '@aster/platform'
import { useState } from 'react'
import type { ListCommandContext } from '../records/command-context'
import type { ImportSession } from './api'
import { started } from './model'
import { useFile } from './use-file'
import { useColumns } from './use-columns'
import { useCheck } from './use-check'
import { useWatchImport } from './use-progress'

type Step = 'file' | 'columns' | 'check' | 'progress'
type Action = () => Promise<string | undefined>
export function useImport(context: ListCommandContext) {
  const {
    api: { imports: api },
    projectId,
  } = context
  const shown = useOnScreen()
  const file = useFile(context)
  const columns = useColumns(api)
  const check = useCheck(api)
  const progress = useWatchImport(api)
  const [step, setStep] = useState<Step>('file')
  const [session, setSession] = useState<ImportSession>()
  const [uploaded, setUploaded] = useState<typeof file.file>()
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string>()
  const [cancelFailed, setCancelFailed] = useState(false)
  const [discard, setDiscard] = useState<'close' | 'replace'>()
  const latest = useKept<ImportSession | string>({
    kind: 'preview',
    name: ['import-mapping', projectId, session?.id],
    read: (signal) =>
      session
        ? api.read(projectId, session.id, signal)
        : Promise.resolve('gone'),
  })
  async function run(action: Action) {
    if (pending) return
    setPending(true)
    setError(undefined)
    // The adapter turns every failure into a reason.
    setError(await action())
    setPending(false)
  }
  function watch(job: ImportSession) {
    setSession(job)
    setStep('progress')
    progress.watch(job)
  }
  async function reload() {
    const result = await latest.read()
    if (result === undefined) return 'connection'
    if (typeof result === 'string') return result
    if (started(result)) watch(result)
    else {
      setSession(result)
      setStep('columns')
    }
    return 'stale_revision'
  }
  async function read() {
    if (!session) return
    setStep('columns')
    const result = await check.read(session)
    if (result === 'stale_revision') return reload()
    if (typeof result === 'string') return result
    setSession({ ...session, columns: result.columns })
    setStep('check')
    return
  }
  async function upload() {
    const result = await file.upload()
    if (typeof result !== 'object') return result
    if (!shown()) {
      await api.cancel(projectId, result.id)
      return
    }
    setUploaded(file.file)
    setSession(result)
    setStep('columns')
    return
  }
  async function leave(then: 'close' | 'replace') {
    setDiscard(undefined)
    if (session && step !== 'progress') {
      const canceled = await api.cancel(projectId, session.id)
      if (
        typeof canceled === 'string' &&
        canceled !== 'gone' &&
        canceled !== 'expired'
      ) {
        setCancelFailed(true)
        return canceled
      }
      setCancelFailed(false)
      setSession(undefined)
      columns.reset()
      check.clear()
    }
    if (then === 'replace') return upload()
    context.onClose()
    return
  }
  function request(then: 'close' | 'replace') {
    if (step !== 'progress' && columns.dirty) setDiscard(then)
    else void run(() => leave(then))
  }
  function submit() {
    if (step === 'file') {
      if (session && uploaded === file.file && session.mode === file.mode) {
        setError(undefined)
        setStep('columns')
      } else request('replace')
    } else if (step === 'columns') void run(read)
    else if (step === 'check' && session) {
      void run(async () => {
        const result = await check.apply(session)
        if (result === 'stale_import_preview') {
          const issue = await read()
          return issue ?? result
        }
        if (typeof result !== 'object') return result
        watch(result)
        return
      })
    } else request('close')
  }
  function change(index: number, target: string) {
    if (!session) return
    check.clear()
    void run(async () => {
      const result = await columns.change(session, index, target)
      if (result === 'stale_revision') return reload()
      if (typeof result === 'string') return result
      setSession(result)
      return
    })
  }
  return {
    session,
    file,
    step,
    preview: check.preview,
    change,
    pending,
    error,
    discard,
    submit,
    row: columns.row,
    cancelFailed: cancelFailed && step !== 'progress',
    close: () => {
      request('close')
    },
    back: () => {
      setError(undefined)
      check.clear()
      setStep(step === 'check' ? 'columns' : 'file')
    },
    cancelDiscard: () => {
      setDiscard(undefined)
    },
    confirmDiscard: () => {
      if (discard) void run(() => leave(discard))
    },
    act: (action: Action) => void run(action),
    download: () => {
      if (session)
        void run(() => api.errors(projectId, session.id, session.fileFormat))
    },
  }
}
export type State = ReturnType<typeof useImport>
