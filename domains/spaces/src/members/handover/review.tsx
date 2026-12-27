import { useMessages } from '@aster/i18n/space-settings'
import {
  ActionList,
  Box,
  Button,
  Description,
  type ActionRow,
  type NavTarget,
} from '@aster/ui'
import { useState } from 'react'
import type { Assignment, Preview, Rejection, Selection } from './api'
import { byKind, reason } from './texts'

type Destination = (id: string) => NavTarget

// Both endpoints return a bounded list without cursors. Reveal it in small groups.
export function Rejections({
  items,
  total,
  link,
  result = false,
}: {
  readonly items: readonly Rejection[]
  readonly total: number
  readonly link: Destination
  readonly result?: boolean
}) {
  const t = useMessages()
  const [limit, setLimit] = useState(20)
  const title = result
    ? t('handoverRejected', { count: total })
    : t('handoverBlocked', { count: total })
  const omitted = total - items.length
  return (
    <>
      {items.length > 0 ? (
        <ActionList
          title={title}
          label={title}
          rows={items.slice(0, limit).map(({ id, code }, index) => ({
            id,
            name: t('handoverOpen', { number: index + 1 }),
            to: link(id),
            detail: t(reason(code)),
          }))}
          footer={
            items.length > limit && (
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
      ) : (
        <Box>{title}</Box>
      )}
      {omitted > 0 && (
        <Description>
          {result
            ? t('handoverHidden', { count: omitted })
            : t('handoverOmitted', { count: omitted })}
        </Description>
      )}
    </>
  )
}

export function Review({
  input,
  preview,
  types,
  link,
}: {
  readonly input: Selection
  readonly preview: Preview
  readonly types: string
  readonly link: Destination
}) {
  const t = useMessages()
  function countOf(kind: Assignment) {
    switch (kind) {
      case 'assignee':
        return preview.assigneeItems
      case 'roles':
        return preview.roleItems
      case 'nodeOwners':
        return preview.nodeOwnerItems
    }
  }
  const rows: ActionRow[] = input.kinds.map((kind) => ({
    id: kind,
    name: t(byKind(kind)),
    meta: t('handoverItems', { count: countOf(kind) }),
  }))
  if (preview.soleActiveNodeItems > 0)
    rows.push({
      id: 'sole',
      name: t('handoverSole'),
      meta: t('handoverItems', { count: preview.soleActiveNodeItems }),
    })
  return (
    <>
      <output>{t('handoverEligible', { count: preview.eligibleItems })}</output>
      {preview.eligibleItems > 5000 && (
        <Description>{t('handoverLimit')}</Description>
      )}
      <Box>{types}</Box>
      <ActionList
        label={t('handoverCounts')}
        title={t('handoverCounts')}
        rows={rows}
      />
      <Description>{t('handoverOverlap')}</Description>
      {preview.hiddenItems > 0 && (
        <Box>{t('handoverHidden', { count: preview.hiddenItems })}</Box>
      )}
      {preview.blockedItems > 0 && (
        <Rejections
          items={preview.rejections}
          total={preview.blockedItems}
          link={link}
        />
      )}
      <Description>{t('handoverUnchanged')}</Description>
    </>
  )
}
