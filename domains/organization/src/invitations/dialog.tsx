import { useLocale } from '@aster/i18n'
import { useMessages } from '@aster/i18n/invitations'
import {
  EmptyState,
  FormDialog,
  FormSkeleton,
  Textarea,
  type ReturnFocus,
} from '@aster/ui'
import { useState } from 'react'
import type { Grant, InvitationsApi } from './api'
import { useInvite, type Problem } from './data'
import { invitationBatch } from './model'
import { grantChoices, useInvitationPlaces } from './places'
import { Roles } from './roles'
import { refusalText, type Translate } from './texts'

type Errors = {
  readonly addresses?: string
  readonly roles?: string
  readonly form?: string
}

function errors(
  t: Translate,
  locale: string,
  problem: Problem | undefined,
): Errors {
  if (!problem) return {}
  switch (problem.reason) {
    case 'empty':
      return { addresses: t('inviteMissing') }
    case 'limit':
      return { addresses: t('inviteMax') }
    case 'invalid':
    case 'duplicate':
      return {
        addresses: t(
          problem.reason === 'invalid' ? 'inviteInvalid' : 'inviteDuplicate',
          {
            addresses: new Intl.ListFormat(locale).format(problem.addresses),
          },
        ),
      }
    case 'pending':
    case 'member':
      return {
        addresses:
          problem.address === undefined
            ? refusalText(t, problem.reason)
            : t(
                problem.reason === 'pending'
                  ? 'invitePendingNamed'
                  : 'inviteMemberNamed',
                {
                  address: problem.address,
                },
              ),
      }
    case 'addresses':
      return { addresses: refusalText(t, problem.reason) }
    case 'grants':
      return { roles: refusalText(t, problem.reason) }
    case 'closed':
    case 'cooldown':
    case 'dailyLimit':
    case 'failed':
    case 'forbidden':
    case 'gone':
    case 'mail':
      return { form: refusalText(t, problem.reason) }
  }
}

export function InviteDialog({
  api,
  open,
  onClose,
  onClosed,
  returnFocus,
  onSent,
}: {
  readonly api: InvitationsApi
  readonly open: boolean
  readonly onClose: () => void
  readonly onClosed: () => void
  readonly returnFocus: ReturnFocus
  readonly onSent?: () => void
}) {
  const t = useMessages()
  const locale = useLocale()
  const [addresses, setAddresses] = useState('')
  const [grants, setGrants] = useState<readonly Grant[]>([])
  const { failure, reject, pending, send } = useInvite(api, () => {
    onSent?.()
    onClose()
  })
  const places = useInvitationPlaces(api)
  const choices =
    places.state === 'ready' ? grantChoices(t, places.value) : undefined
  const invalid = errors(t, locale, failure)
  const problem =
    grants.length > 20
      ? t('inviteRoleLimit')
      : choices && grants.some(choices.missing)
        ? t('inviteRemoveUnavailable')
        : undefined
  const blocked = problem !== undefined || places.state === 'loading'
  function submit() {
    const input = invitationBatch(addresses, grants)
    if ('reason' in input) reject(input)
    else if (!blocked) send(input)
  }

  return (
    <FormDialog
      title={t('invitePeople')}
      description={t('inviteHow')}
      open={open}
      onOpenChange={onClose}
      onClosed={onClosed}
      returnFocus={returnFocus}
      cancelLabel={t('stepCancel')}
      submitLabel={t('inviteSend')}
      pending={pending ? t('inviteSending') : undefined}
      blocked={blocked}
      error={invalid.form}
      onSubmit={submit}
    >
      <Textarea
        label={t('inviteAddresses')}
        value={addresses}
        onValueChange={(next) => {
          setAddresses(next)
          reject(undefined)
        }}
        error={invalid.addresses}
        focusRequest={invalid.addresses !== undefined ? failure : undefined}
      />
      {choices && (
        <Roles
          choices={choices}
          grants={grants}
          disabled={pending}
          onChange={(next) => {
            setGrants(next)
            reject(undefined)
          }}
          error={problem ?? invalid.roles}
          focus={invalid.roles !== undefined ? failure : undefined}
        />
      )}
      {places.state === 'loading' && (
        <FormSkeleton single label={t('placesLoading')} />
      )}
      {places.state === 'failed' && (
        <EmptyState
          icon="CircleAlert"
          alert
          title={t('invitePlacesFailed')}
          action={{ label: t('drawerRetry'), onClick: places.onRetry }}
        />
      )}
    </FormDialog>
  )
}
