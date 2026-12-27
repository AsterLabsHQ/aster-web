import { useMessages, type Message } from '@aster/i18n/automation'
import type { Answer } from '@aster/platform'
import {
  Button,
  ErrorMessage,
  FormSkeleton,
  LoadMore,
  type LoadMoreProps,
} from '@aster/ui'
import type { ReactNode } from 'react'
import type { Refusal } from './port'

const failures: Record<Refusal, Message> = {
  stale: 'autoStale',
  staleTemplate: 'autoTemplateStale',
  activated: 'autoAlreadyActive',
  forbidden: 'autoForbidden',
  gone: 'memberGone',
  noEvent: 'autoNoEvent',
  invalid: 'autoInvalid',
  failed: 'recordFailed',
  authority: 'autoAuthority',
  noAssignees: 'autoNoAssignees',
  noAssignmentRight: 'autoAssignRight',
  invalidAssignee: 'autoInvalidAssignee',
  invalidDates: 'autoInvalidDates',
  channelGone: 'autoChannelGone',
  recipientLost: 'autoRecipientLost',
  missingItem: 'autoMissingItem',
  trialSelector: 'autoTrialSelector',
}

export function failureText(reason: Refusal) {
  return failures[reason]
}

export function Reading<T>({
  answer,
  children,
}: {
  readonly answer: Answer<T>
  readonly children: (value: T) => ReactNode
}) {
  const t = useMessages()
  if (answer.state === 'ready') return children(answer.value)
  if (answer.state === 'loading')
    return <FormSkeleton single label={t('placesLoading')} />
  return (
    <div className="flex flex-wrap items-center gap-2">
      <ErrorMessage>{t('recordFailed')}</ErrorMessage>
      <Button size="sm" onClick={answer.onRetry}>
        {t('drawerRetry')}
      </Button>
    </div>
  )
}

export function More({ more }: { readonly more: LoadMoreProps['more'] }) {
  const t = useMessages()
  return (
    <LoadMore
      more={more}
      labels={{
        load: t('inboxMore'),
        failed: t('inboxMoreFailed'),
        all: t('inboxMoreAll'),
      }}
    />
  )
}
