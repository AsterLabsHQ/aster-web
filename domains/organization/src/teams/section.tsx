import { useLocale } from '@aster/i18n'
import { useMessages } from '@aster/i18n/planning-teams'
import {
  ActionList,
  Button,
  Description,
  EmptyState,
  Inline,
  ItemHeading,
  PlaceSkeleton,
  Tag,
  useOpening,
  type ActionRow,
  type ButtonProps,
} from '@aster/ui'
import { useState } from 'react'
import type { PlanningTeamsApi } from './api'
import { useTeams } from './data'
import { TeamDialog } from './dialog'

export function PlanningTeams({ api }: { readonly api: PlanningTeamsApi }) {
  const t = useMessages()
  const answer = useTeams(api, useLocale())
  const { start, now } = useOpening<string | undefined>()
  const [createButton] = useState<NonNullable<ButtonProps['triggerRef']>>({
    current: null,
  })
  if (answer.state === 'loading')
    return <PlaceSkeleton label={t('placesLoading')} />
  if (answer.state === 'failed')
    return (
      <EmptyState
        level={2}
        alert
        icon="CircleAlert"
        title={t('placesFailed')}
        action={{ label: t('drawerRetry'), onClick: answer.onRetry }}
      />
    )
  if (!answer.value)
    return <EmptyState level={2} alert icon="User" title={t('teamForbidden')} />

  const rows: ActionRow[] = answer.value.map(
    ({ id, name, active, visibility }) => ({
      id,
      name,
      tag: (
        <Tag hue={active ? 'green' : 'gray'}>
          {t(active ? 'teamActive' : 'teamInactive')}
        </Tag>
      ),
      detail: t(visibility === 'members' ? 'teamForMembers' : 'teamForSpaces'),
      actionLabel: t('teamEditAction'),
      actionAriaLabel: t('teamEditNamed', { name }),
      onAction: ({ currentTarget }) => {
        start(id, { current: currentTarget })
      },
    }),
  )
  const title = t('planningTeamsTitle')
  const editing = now?.value
  const removed =
    editing !== undefined && !rows.some(({ id }) => id === editing)
  return (
    <>
      <Inline className="items-center justify-between gap-2">
        <ItemHeading>{title}</ItemHeading>
        <Button
          variant="primary"
          icon="Plus"
          triggerRef={createButton}
          onClick={() => {
            start(undefined, createButton)
          }}
        >
          {t('teamNew')}
        </Button>
      </Inline>
      <Description>{t('planningTeamsHint')}</Description>
      <ActionList
        label={title}
        rows={rows}
        empty={<EmptyState icon="User" title={t('planningTeamsEmpty')} />}
      />
      {now && (
        <TeamDialog
          key={now.number}
          api={api}
          dialog={removed ? { ...now, returnFocus: createButton } : now}
        />
      )}
    </>
  )
}
