import { currentDay, useLocale, useMomentTexts } from '@aster/i18n'
import { useMessages } from '@aster/i18n/invitations'
import {
  ActionList,
  Button,
  EmptyState,
  ErrorMessage,
  Inline,
  ItemHeading,
  LoadMore,
  PlaceSkeleton,
  Tag,
  useOpening,
  type ActionRow,
  type ButtonProps,
} from '@aster/ui'
import { useState } from 'react'
import { commands, InvitationAction, type Question } from './actions'
import type { Invitation, InvitationsApi } from './api'
import { useInvitations } from './data'
import { InviteDialog } from './dialog'
import { grantChoices, useInvitationPlaces } from './places'
import { roleName, statusName } from './texts'

type Pages = ReturnType<typeof useInvitations>
type Props = { readonly api: InvitationsApi }

function Directory({ api, pages }: Props & { readonly pages: Pages }) {
  const t = useMessages()
  const [today] = useState(currentDay)
  const when = useMomentTexts(today)
  const labels = new Intl.ListFormat(useLocale(), { type: 'unit' })
  const [createButton] = useState<NonNullable<ButtonProps['triggerRef']>>({
    current: null,
  })
  const { start: invite, now: form } = useOpening<undefined>()
  const { start: ask, now: question } = useOpening<Question>()
  const places = useInvitationPlaces(api)
  const choices =
    places.state === 'ready' ? grantChoices(t, places.value) : undefined

  function row(invitation: Invitation): ActionRow {
    const { id, target, invitedBy, createdAt, expiresAt, roleGrants, status } =
      invitation
    const pending = status === 'pending'
    const date = when(new Date(createdAt)).full
    const end = when(new Date(expiresAt)).full
    const roles = roleGrants.map((grant) =>
      t('inviteGrant', {
        name:
          choices?.choice(grant).label ??
          t(places.state === 'failed' ? 'inviteUnavailable' : 'placesLoading'),
        role: roleName(t, grant),
      }),
    )
    const detail = labels.format([
      ...(pending ? [t('inviteExpires', { date: end })] : []),
      ...roles,
    ])
    return {
      id,
      name: target,
      meta: t('inviteBy', { name: invitedBy.name, date }),
      detail: detail === '' ? undefined : detail,
      tag: (
        <Tag hue={pending ? 'blue' : 'gray'}>{statusName(t, invitation)}</Tag>
      ),
      menu:
        pending && !pages.stale
          ? {
              label: t('inviteActions', { address: target }),
              items: commands.map((command) => ({
                label: t(command.name),
                tone:
                  command.tone === 'destructive' ? 'destructive' : 'default',
                onSelect: (button) => {
                  ask({ ...command, invitation }, button)
                },
              })),
            }
          : undefined,
    }
  }
  const pending = pages.items.filter((item) => item.status === 'pending')
  const history = pages.items.filter((item) => item.status !== 'pending')
  const remaining = question?.value.invitation.id
  const gone = pages.stale || !pending.some(({ id }) => id === remaining)

  return (
    <>
      <Inline className="items-center justify-between gap-2">
        <ItemHeading>{t('inviteOpen')}</ItemHeading>
        <Button
          variant="primary"
          icon="Plus"
          triggerRef={createButton}
          onClick={() => {
            invite(undefined, createButton)
          }}
        >
          {t('invitePeople')}
        </Button>
      </Inline>
      {pages.stale && (
        <Inline className="items-center gap-2">
          <ErrorMessage>{t('inviteStale')}</ErrorMessage>
          <Button
            onClick={() => {
              void pages.refresh()
            }}
          >
            {t('drawerRetry')}
          </Button>
        </Inline>
      )}
      {places.state === 'failed' && (
        <Inline className="items-center gap-2">
          <ErrorMessage>{t('invitePlacesFailed')}</ErrorMessage>
          <Button onClick={places.onRetry}>{t('drawerRetry')}</Button>
        </Inline>
      )}
      <ActionList
        label={t('inviteOpen')}
        rows={pending.map(row)}
        empty={t(pages.more ? 'inviteNoOpenHere' : 'inviteEmpty')}
      />
      {history.length > 0 && (
        <ActionList
          title={t('inviteHistory')}
          label={t('inviteHistory')}
          rows={history.map(row)}
        />
      )}
      <LoadMore
        more={pages.more}
        labels={{
          load: t('inboxMore'),
          failed: t('inboxMoreFailed'),
          all: t('inboxMoreAll'),
        }}
      />
      {form && (
        <InviteDialog
          key={form.number}
          api={api}
          open={form.open}
          onClose={form.onClose}
          onClosed={form.onClosed}
          returnFocus={form.returnFocus}
        />
      )}
      {question && (
        <InvitationAction
          key={question.number}
          api={api}
          pages={pages}
          dialog={gone ? { ...question, returnFocus: createButton } : question}
        />
      )}
    </>
  )
}

export function InvitationsSection({ api }: Props) {
  const t = useMessages()
  const pages = useInvitations(api)
  if (pages.answer.state === 'loading')
    return <PlaceSkeleton label={t('placesLoading')} />
  if (pages.answer.state === 'failed')
    return (
      <EmptyState
        level={2}
        alert
        icon="CircleAlert"
        title={t('placesFailed')}
        action={{ label: t('drawerRetry'), onClick: pages.answer.onRetry }}
      />
    )
  if (pages.denied)
    return (
      <EmptyState level={2} alert icon="User" title={t('inviteForbidden')} />
    )
  return <Directory api={api} pages={pages} />
}
