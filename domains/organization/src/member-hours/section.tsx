import { useMessages } from '@aster/i18n/member-hours'
import {
  Button,
  Description,
  EmptyState,
  Inline,
  ItemHeading,
  PlaceSkeleton,
  SearchSelect,
  useOpening,
  type ButtonProps,
} from '@aster/ui'
import { useState } from 'react'
import type { Member, MemberHoursApi } from './api'
import { useHoursMembers } from './data'
import { MemberHoursDialog } from './dialog'

export function MemberHoursSection({ api }: { readonly api: MemberHoursApi }) {
  const t = useMessages()
  const answer = useHoursMembers(api)
  const [selected, select] = useState<string>()
  const { start, now } = useOpening<Member>()
  const [trigger] = useState<NonNullable<ButtonProps['triggerRef']>>({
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
    return <EmptyState level={2} alert icon="User" title={t('placeGone')} />
  const person = answer.value.find(({ id }) => id === selected)
  return (
    <>
      <ItemHeading>{t('hoursTitle')}</ItemHeading>
      <Description>{t('hoursChooseHint')}</Description>
      <SearchSelect
        label={t('hoursMember')}
        placeholder={t('hoursChooseMember')}
        items={answer.value}
        value={person ?? null}
        onValueChange={(choice) => {
          select(choice?.id)
        }}
        labels={{
          search: t('gridFilterPeople'),
          empty: t('gridNoMatches'),
          searching: t('gridSearching'),
          failed: t('gridSearchFailed'),
          clear: t('gridClearSelection'),
          overflowText: (count) => t('gridMore', { count }),
          overflowLabel: (count) => t('avatarOverflow', { count }),
        }}
      />
      <Inline>
        <Button
          variant="primary"
          triggerRef={trigger}
          keepsFocus
          disabled={!person}
          onClick={() => {
            if (person) start({ id: person.id, name: person.label }, trigger)
          }}
        >
          {t('hoursOpen')}
        </Button>
      </Inline>
      {now && (
        <MemberHoursDialog
          key={now.number}
          api={api}
          member={now.value}
          open={now.open}
          onClose={now.onClose}
          onClosed={now.onClosed}
          returnFocus={now.returnFocus}
        />
      )}
    </>
  )
}
