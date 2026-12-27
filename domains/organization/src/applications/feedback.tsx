import { useMessages, type Message } from '@aster/i18n/applications'
import type { Answer } from '@aster/platform'
import {
  EmptyState,
  ErrorMessage,
  FormSkeleton,
  type useOpening,
} from '@aster/ui'
import type { ReactNode } from 'react'
import type { ApplicationRefusal } from './data/api'

export type Dialog<Value> = NonNullable<
  ReturnType<typeof useOpening<Value>>['now']
>

const refusals: Record<ApplicationRefusal, Message> = {
  name: 'appNameInvalid',
  identifier: 'appIdentifierInvalid',
  scopes: 'appScopesInvalid',
  missing: 'appMissing',
  installed: 'appAlreadyInstalled',
  gone: 'appGone',
  projectAdmin: 'appProjectAdmin',
  projectGone: 'appProjectGone',
  role: 'appRoleInvalid',
  forbidden: 'appForbidden',
  failed: 'recordFailed',
}

export function failureText(reason: ApplicationRefusal) {
  return refusals[reason]
}

export function Reading<Value>({
  answer,
  children,
}: {
  readonly answer: Answer<Value | null>
  readonly children: (value: NonNullable<Value>) => ReactNode
}) {
  const t = useMessages()
  if (answer.state === 'loading')
    return <FormSkeleton label={t('placesLoading')} />
  if (answer.state === 'failed')
    return (
      <EmptyState
        alert
        icon="CircleAlert"
        title={t('placesFailed')}
        action={{ label: t('drawerRetry'), onClick: answer.onRetry }}
      />
    )
  if (answer.value == null)
    return <ErrorMessage>{t('appForbidden')}</ErrorMessage>
  return children(answer.value)
}
