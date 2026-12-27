import { useMessages } from '@aster/i18n/bulk'
import { ActionList, Button, Description, ErrorMessage } from '@aster/ui'
import { useId, useState } from 'react'
import type { BatchJob, BatchRejection } from '../api'
import { reasonMessage } from '../reason'
import { refusedIds } from './model'
import { rejections, type BatchContext } from './readings'
import { useResult } from './use-result'

export function Refused({
  context,
  job,
  close,
}: {
  context: BatchContext
  job: BatchJob
  close: () => void
}) {
  const t = useMessages()
  const { value, error, retry } = useResult(
    rejections(context, job.id, useId()),
  )
  const [limit, setLimit] = useState(20)
  if (error !== undefined)
    return (
      <>
        <ErrorMessage>{t(reasonMessage(error))}</ErrorMessage>
        <Button onClick={retry}>{t('drawerRetry')}</Button>
      </>
    )
  if (!value) return <output>{t('placesLoading')}</output>
  const { select } = context
  const ids = refusedIds(job, value)
  const title = t('jobRefused', { count: job.rejectedItems })
  const missing = job.rejectedItems - value.length
  function rejection({ id, code }: BatchRejection, index: number) {
    if (code === 'record_not_found') return { id, name: t('bulkUnavailable') }
    const link = context.linkTo(id)
    return {
      id,
      name: context.name?.(id) ?? t('jobItem', { number: index + 1 }),
      detail: t(reasonMessage(code)),
      to: {
        ...link,
        onFollow: () => {
          close()
          link.onFollow()
        },
      },
    }
  }
  return (
    <>
      {ids &&
        (select ? (
          <Button
            onClick={() => {
              select(ids)
              close()
            }}
          >
            {t('jobReselect')}
          </Button>
        ) : (
          <Description>{t('jobReselectHint')}</Description>
        ))}
      {missing > 0 && (
        <Description>{t('jobMissing', { count: missing })}</Description>
      )}
      <ActionList
        title={title}
        label={title}
        rows={value.slice(0, limit).map(rejection)}
        footer={
          value.length > limit && (
            <Button
              onClick={() => {
                setLimit(limit + 20)
              }}
            >
              {t('inboxMore')}
            </Button>
          )
        }
      />
    </>
  )
}
