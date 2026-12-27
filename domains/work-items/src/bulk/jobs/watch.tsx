import { useMessages } from '@aster/i18n/bulk'
import { useAnswer, useKept, useWatches } from '@aster/platform'
import { useToast } from '@aster/ui'
import { useEffect, useEffectEvent, useId, useState } from 'react'
import type { BatchJob } from '../api'
import { reasonMessage } from '../reason'
import { useRefreshBatch } from '../refresh'
import { createPart } from '../../part'
import { PartLoader } from '../../part-loader'
import type { JobOpening } from './dialog'
import { followBatch, jobState, outcome, running } from './model'
import { detail, history, type BatchContext } from './readings'

type Frame = Pick<BatchContext, 'api' | 'projectId' | 'watch' | 'linkTo'>

function loadResults() {
  return import('./dialog')
}
const results = createPart<JobOpening>(loadResults)

function show(frame: Frame, page: BatchContext | undefined, id?: string) {
  frame.watch(
    'bulk-result/' + frame.projectId + '/' + (id ?? 'history'),
    (finish) => (
      <PartLoader
        part={results}
        context={{ context: page ?? frame, initial: id, finish }}
      />
    ),
  )
}

function Watch({
  frame,
  page,
  id,
  finish,
}: {
  frame: Frame
  page: () => BatchContext | undefined
  id: string
  finish: () => void
}) {
  const t = useMessages()
  const toast = useToast()
  const join = useWatches()
  const refresh = useRefreshBatch(frame.projectId)
  const kept = useKept(detail(frame, id))
  const recent = useKept(history(frame))
  const read = useEffectEvent(kept.read)
  const subject = 'bulk/' + frame.projectId + '/' + id
  const report = useEffectEvent((value: BatchJob | string) => {
    const inspect = () => {
      show(frame, page(), id)
    }
    if (typeof value === 'string') {
      if (value !== 'failed') void recent.refresh()
      toast.show({
        id: subject,
        title: t(reasonMessage(value)),
        tone: 'warning',
        ...(value === 'failed' && {
          action: { label: t('jobOpenProgress'), onSelect: inspect },
        }),
      })
      return
    }
    const list = recent.get()
    if (
      list !== undefined &&
      typeof list !== 'string' &&
      list.some((job) => job.id === id)
    ) {
      recent.change((jobs) =>
        typeof jobs === 'string'
          ? jobs
          : jobs.map((job) => (job.id === id ? value : job)),
      )
    }
    const title = t(jobState(value.status))
    if (running(value)) {
      toast.show({
        id: subject,
        title,
        detail: t('jobProgress', {
          done: outcome(value).done,
          count: value.totalItems,
        }),
        action: { label: t('jobOpenProgress'), onSelect: inspect },
      })
      return
    }
    refresh([])
    toast.show({
      id: subject,
      title,
      detail: t('jobOutcome', {
        count: value.changedItems,
        refused: value.rejectedItems,
      }),
      tone:
        value.status === 'failed'
          ? 'destructive'
          : value.status === 'completed' && value.rejectedItems === 0
            ? 'success'
            : 'warning',
      action: { label: t('jobOpenResults'), onSelect: inspect },
    })
  })
  useEffect(
    () =>
      join(
        subject,
        {
          read: () => read(),
          report: (value: BatchJob | string) => {
            report(value)
          },
          finish,
        },
        followBatch,
      ),
    [join, subject, finish],
  )
  return null
}

// A watcher must outlive the list without keeping its rows and selection callbacks.
function createPage() {
  let current: BatchContext | undefined
  const watched = new Set<string>()
  return {
    enter(context: BatchContext) {
      current = context
      return () => {
        current = undefined
      }
    },
    get: (projectId: string) =>
      current?.projectId === projectId ? current : undefined,
    follow(subject: string) {
      if (watched.has(subject)) return false
      watched.add(subject)
      return true
    },
    stop(subject: string) {
      watched.delete(subject)
    },
  }
}

export function useBatches(context: BatchContext) {
  const { api, projectId, linkTo, watch } = context
  const frame = { api, projectId, linkTo, watch }
  const [page] = useState(createPage)
  const opening = useId()
  const reading = history(frame)
  const kept = useKept(reading)
  const answer = useAnswer({ ...reading, select: (value) => value })
  const jobs = answer.state === 'ready' ? answer.value : undefined
  useEffect(() => page.enter(context), [page, context])
  function follow({ id }: BatchJob) {
    const subject = 'bulk/' + projectId + '/' + id + '/' + opening
    if (!page.follow(subject)) return
    watch(subject, (finish) => (
      <Watch
        frame={frame}
        page={() => page.get(projectId)}
        id={id}
        finish={() => {
          page.stop(subject)
          finish()
        }}
      />
    ))
  }
  const discover = useEffectEvent((items: readonly BatchJob[]) => {
    items.filter(running).forEach(follow)
  })
  useEffect(() => {
    if (jobs !== undefined && typeof jobs !== 'string') discover(jobs)
  }, [jobs])
  return {
    start: (job: BatchJob) => {
      follow(job)
      void kept.refresh()
    },
    inspect: () => {
      show(frame, context)
    },
  }
}
