import { useMessages } from '@aster/i18n/bulk'
import { ActionList, Button, Description } from '@aster/ui'
import { useState } from 'react'
import type { BatchDecision, BatchInput } from './api'
import type { ReviewPlan } from './use-commit'
import type { CommandContext } from './context'
import { changesIn, fieldName, reviewOrder } from './model'
import { reasonMessage } from './reason'

export function ReviewList({
  context,
  plan,
  input,
  current,
}: {
  context: CommandContext
  plan: ReviewPlan | undefined
  input: BatchInput
  current?: ReadonlyMap<string, string> | undefined
}) {
  const t = useMessages()
  const [size, setSize] = useState(25)
  const fields = 'list' in context ? context.list.schema.fields : []
  function problem(item: BatchDecision) {
    const details = item.fieldErrors?.map((issue) => {
      const name = fieldName(issue, fields)
      const reason = t(reasonMessage(issue.code))
      return name !== undefined
        ? t('bulkFieldError', { field: name, reason })
        : reason
    })
    return details && details.length > 0
      ? details.join(' ')
      : t(reasonMessage(item.code))
  }
  const submitted = new Set(input.items.map((item) => item.id))
  const preview = plan?.preview
  const { decisions, positions, rows } = reviewOrder(context.items, preview)
  const changed = preview
    ? changesIn(preview)
    : plan?.job
      ? submitted
      : undefined
  const submit = context.mode === 'node' || plan?.job !== undefined
  function reviewRow(item: CommandContext['items'][number]) {
    const decision = decisions.get(item.id)
    if (decision?.code === 'record_not_found')
      return { id: item.id, name: t('bulkUnavailable') }
    const at = positions.get(item.id)
    const unchanged = !submitted.has(item.id) || decision?.willChange === false
    const detail = unchanged
      ? t('bulkUnchanged')
      : decision?.willArchive === true
        ? t('bulkWillArchive')
        : decision?.allowed === true
          ? t(preview?.canApply === true ? 'bulkAllowed' : 'bulkWillWait')
          : undefined
    const state = [item.statusName, current?.get(item.id), detail].filter(
      Boolean,
    )
    return {
      id: item.id,
      name:
        at === undefined
          ? item.title
          : t('bulkPosition', { position: at + 1, name: item.title }),
      meta: item.displayCode,
      to: context.deleted ? undefined : context.api.linkTo(item.id),
      detail: state.length ? state.join(' · ') : undefined,
      error: decision?.allowed === false ? problem(decision) : undefined,
    }
  }
  const label = t(preview?.executionOrder ? 'bulkOrder' : 'bulkItems')
  return (
    <>
      {changed && (
        <>
          <Description>
            {t(submit ? 'bulkSubmit' : 'bulkChange', {
              count: changed.size,
            })}
          </Description>
          <Description>
            {t('bulkStay', { count: rows.length - changed.size })}
          </Description>
        </>
      )}
      <ActionList
        title={label}
        label={label}
        rows={rows.slice(0, size).map(reviewRow)}
        footer={
          rows.length > size && (
            <Button
              onClick={() => {
                setSize(size + 25)
              }}
            >
              {t('bulkMoreItems')}
            </Button>
          )
        }
      />
    </>
  )
}
