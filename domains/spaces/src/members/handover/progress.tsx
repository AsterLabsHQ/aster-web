import { useMessages } from '@aster/i18n/space-settings'
import {
  useAnswer,
  useKept,
  useRefreshOf,
  useWatches,
  type Reading,
} from '@aster/platform'
import {
  Box,
  Button,
  Description,
  ErrorMessage,
  useToast,
  type NavTarget,
} from '@aster/ui'
import { useEffect, useEffectEvent, useId, type ReactNode } from 'react'
import type { Batch, HandoverApi, Refusal, Rejection } from './api'
import { Rejections } from './review'
import { remaining, running, type Submitted } from './selection'
import { reason, refusal } from './texts'

function detail(
  api: HandoverApi,
  { projectId, id }: Submitted,
): Reading<Batch | Refusal> {
  return {
    // A later submission can return the same batch. It must read the status again.
    kind: 'preview',
    name: ['handover', projectId, id],
    staleTime: Infinity,
    read: (signal) => api.batch(projectId, id, signal),
  }
}
function title(batch: Batch) {
  switch (batch.status) {
    case 'completed':
      return 'handoverFinished'
    case 'canceled':
      return 'handoverCanceled'
    case 'failed':
    case 'queued':
    case 'running':
      return 'handoverInterrupted'
  }
}

export type WatchProps = {
  readonly api: HandoverApi
  readonly job: Submitted
  readonly visible: () => boolean
  readonly inspect: (job: Submitted) => void
  readonly finish: () => void
}

// A repeated submission can name a job the frame is already watching.
// Observers share the read and publish a single outcome.
export function Watch({ api, job, visible, inspect, finish }: WatchProps) {
  const t = useMessages()
  const toast = useToast()
  const refresh = useRefreshOf()
  const join = useWatches()
  const kept = useKept(detail(api, job))
  const read = useEffectEvent(kept.read)
  const report = useEffectEvent((batch: Batch | Refusal, shown: boolean) => {
    void refresh({ kind: 'window', name: ['records', job.projectId] })
    void refresh({ kind: 'window', name: ['my-work'] })
    if (
      batch === 'forbidden' ||
      (typeof batch !== 'string' &&
        batch.errorCode === 'project_admin_required')
    )
      void refresh({ kind: 'metadata', name: ['workspace', job.projectId] })
    if (shown) return
    if (typeof batch === 'string') {
      toast.show({ tone: 'destructive', title: t(refusal(batch)) })
      return
    }
    toast.show({
      tone:
        batch.status === 'failed'
          ? 'destructive'
          : batch.changedItems === job.eligible
            ? 'success'
            : 'warning',
      title: t(title(batch)),
      detail: t('handoverChanged', { count: batch.changedItems }),
      action: {
        label: t('handoverResults'),
        onSelect: () => {
          inspect(job)
        },
      },
    })
  })
  useEffect(
    () =>
      join(
        'handover/' + job.id,
        { visible, finish },
        () => async (listeners, signal) => {
          const batch = await read()
          if (signal.aborted) return 'stop'
          if (batch === undefined || batch === 'connection') return 'failed'
          if (typeof batch !== 'string' && running(batch)) return 'later'
          const current = [...listeners]
          report(
            batch,
            current.some((one) => one.visible()),
          )
          for (const one of current) one.finish()
          return 'stop'
        },
      ),
    [join, job.id, visible, finish],
  )
  return null
}

type ProgressProps = {
  readonly api: HandoverApi
  readonly job: Submitted
  readonly link: (id: string) => NavTarget
}

function rejectionReading(
  api: HandoverApi,
  job: Submitted,
  opening: string,
): Reading<readonly Rejection[] | Refusal> {
  return {
    kind: 'preview',
    name: ['handover-rejections', job.projectId, job.id, opening],
    staleTime: Infinity,
    read: (signal) => api.rejections(job.projectId, job.id, signal),
  }
}

function Failures({
  api,
  job,
  link,
  total,
}: ProgressProps & { readonly total: number }) {
  const t = useMessages()
  // Reopening results rechecks visibility, even when the batch itself is still cached.
  const reading = rejectionReading(api, job, useId())
  const kept = useKept(reading)
  const answer = useAnswer({ ...reading, select: (value) => value })
  if (answer.state === 'loading') return <output>{t('placesLoading')}</output>
  const items = answer.state === 'ready' ? answer.value : undefined
  if (items === undefined || typeof items === 'string')
    return (
      <>
        <Box>{t('handoverRejected', { count: total })}</Box>
        <ErrorMessage>
          {t(items !== undefined ? refusal(items) : 'handoverConnection')}
        </ErrorMessage>
        <Button onClick={() => void kept.refresh()}>{t('drawerRetry')}</Button>
      </>
    )
  return <Rejections result items={items} total={total} link={link} />
}

export function Progress({
  api,
  job,
  link,
  again,
}: ProgressProps & {
  readonly again: ReactNode
}) {
  const t = useMessages()
  const reading = detail(api, job)
  const kept = useKept(reading)
  const answer = useAnswer({ ...reading, select: (value) => value })
  const batch = answer.state === 'ready' ? answer.value : undefined
  if (typeof batch === 'string' && batch !== 'connection')
    return <ErrorMessage>{t(refusal(batch))}</ErrorMessage>
  if (batch === undefined || batch === 'connection' || running(batch))
    return (
      <>
        {batch === 'connection' && (
          <>
            <ErrorMessage>{t('handoverConnection')}</ErrorMessage>
            <Button onClick={() => void kept.refresh()}>
              {t('drawerRetry')}
            </Button>
          </>
        )}
        <output>
          {batch !== undefined && batch !== 'connection'
            ? t('handoverProgress', {
                done: batch.changedItems + batch.rejectedItems,
                count: batch.totalItems,
              })
            : t('handoverChecking')}
        </output>
        <Description>{t('handoverBackground')}</Description>
      </>
    )
  const { untried, outside } = remaining(batch, job.eligible)
  return (
    <>
      <output>{t(title(batch))}</output>
      <Box>{t('handoverChanged', { count: batch.changedItems })}</Box>
      {batch.errorCode !== undefined && batch.errorCode !== '' && (
        <ErrorMessage>{t(reason(batch.errorCode))}</ErrorMessage>
      )}
      {untried > 0 && <Box>{t('handoverUntried', { count: untried })}</Box>}
      {outside > 0 && <Box>{t('handoverOutside', { count: outside })}</Box>}
      {batch.rejectedItems > 0 && (
        <Failures api={api} job={job} link={link} total={batch.rejectedItems} />
      )}
      {batch.changedItems < job.eligible &&
        batch.errorCode !== 'project_admin_required' &&
        again}
    </>
  )
}
