import { currentDay, useMomentTexts } from '@aster/i18n'
import { useMessages } from '@aster/i18n/bulk'
import {
  ActionList,
  Box,
  Button,
  ConfirmDialog,
  Description,
  ErrorMessage,
  FormDialogStep,
  FormDialogSteps,
} from '@aster/ui'
import { useState } from 'react'
import type { BatchJob } from '../api'
import { reasonMessage } from '../reason'
import { jobName, jobState, outcome, running } from './model'
import { history, type BatchContext } from './readings'
import { Refused } from './refused'
import { useJob, useResult } from './use-result'

type Step = {
  readonly context: BatchContext
  readonly open: boolean
  readonly close: () => void
}

function summary(t: ReturnType<typeof useMessages>, job: BatchJob) {
  return running(job)
    ? t('jobProgress', { done: outcome(job).done, count: job.totalItems })
    : t('jobOutcome', { count: job.changedItems, refused: job.rejectedItems })
}

function Recent({
  context,
  open,
  close,
  choose,
}: Step & { choose: (id: string) => void }) {
  const t = useMessages()
  const moment = useMomentTexts(currentDay())
  const { value, error, retry } = useResult(history(context))
  function jobRow(job: BatchJob) {
    return {
      id: job.id,
      name: t(jobName(job.action)),
      meta: moment(new Date(job.createdAt)).full,
      detail: t('timelineLinkSummary', {
        value: t(jobState(job.status)),
        summary: summary(t, job),
      }),
      actionLabel: t(running(job) ? 'jobOpenProgress' : 'jobOpenResults'),
      onAction: () => {
        choose(job.id)
      },
    }
  }
  return (
    <FormDialogStep
      open={open}
      onOpenChange={close}
      title={t('jobHistory')}
      description={t('jobRecent')}
      submitLabel={t('close')}
      onSubmit={close}
      error={error === undefined ? undefined : t(reasonMessage(error))}
    >
      {value ? (
        <ActionList
          label={t('jobHistory')}
          rows={value.map(jobRow)}
          empty={t('jobEmpty')}
        />
      ) : error !== undefined ? (
        <Button onClick={retry}>{t('drawerRetry')}</Button>
      ) : (
        <output>{t('placesLoading')}</output>
      )}
    </FormDialogStep>
  )
}

function Results({
  context,
  open,
  close,
  id,
  back,
}: Step & {
  id: string
  back: () => void
}) {
  const t = useMessages()
  const {
    value: job,
    error,
    retry,
    pending,
    stop,
    refusal,
  } = useJob(context, id)
  const [confirm, setConfirm] = useState(false)
  const untried = job ? outcome(job).untried : 0
  const problem = error ?? refusal
  return (
    <FormDialogStep
      open={open}
      onOpenChange={close}
      title={job ? t(jobState(job.status)) : t('jobHistory')}
      description={job ? t(jobName(job.action)) : t('jobRecent')}
      submitLabel={t('close')}
      onSubmit={close}
      beside={
        <Button onClick={back} disabled={pending}>
          {t('jobList')}
        </Button>
      }
      pending={pending ? t('jobCancelPending') : undefined}
      error={problem === undefined ? undefined : t(reasonMessage(problem))}
    >
      {job ? (
        <>
          <output>{summary(t, job)}</output>
          {job.errorCode !== undefined && (
            <ErrorMessage>{t(reasonMessage(job.errorCode))}</ErrorMessage>
          )}
          {running(job) ? (
            <>
              <Description>{t('jobCancelNote')}</Description>
              <Button
                disabled={pending}
                onClick={() => {
                  setConfirm(true)
                }}
              >
                {t('jobCancel')}
              </Button>
              <ConfirmDialog
                open={confirm}
                onOpenChange={setConfirm}
                tone="destructive"
                title={t('jobCancelQuestion')}
                description={t('jobCancelNote')}
                confirmLabel={t('jobCancel')}
                cancelLabel={t('jobKeep')}
                onConfirm={() => {
                  setConfirm(false)
                  stop()
                }}
              />
            </>
          ) : (
            <>
              {untried > 0 && <Box>{t('jobUntried', { count: untried })}</Box>}
              {job.rejectedItems > 0 && (
                <Refused context={context} job={job} close={close} />
              )}
            </>
          )}
        </>
      ) : error !== undefined ? (
        <Button onClick={retry}>{t('drawerRetry')}</Button>
      ) : (
        <output>{t('placesLoading')}</output>
      )}
    </FormDialogStep>
  )
}

export type JobOpening = {
  context: BatchContext
  initial: string | undefined
  finish: () => void
}
export default function BatchDialog({
  context: { context, initial, finish },
}: {
  context: JobOpening
}) {
  const [open, setOpen] = useState(true)
  const [id, choose] = useState(initial)
  function close() {
    setOpen(false)
  }
  return (
    <FormDialogSteps
      open={open}
      onOpenChange={close}
      onClosed={finish}
      returnFocus={context.focus}
    >
      {id === undefined ? (
        <Recent context={context} open={open} close={close} choose={choose} />
      ) : (
        <Results
          context={context}
          open={open}
          close={close}
          id={id}
          back={() => {
            choose(undefined)
          }}
        />
      )}
    </FormDialogSteps>
  )
}
