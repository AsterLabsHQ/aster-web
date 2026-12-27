import { currentDay, useMomentTexts } from '@aster/i18n'
import { useMessages } from '@aster/i18n/space-settings'
import {
  Block,
  Button,
  EmptyState,
  ErrorMessage,
  FormValue,
  PageBody,
  PageForm,
  Textarea,
} from '@aster/ui'
import { useState } from 'react'
import type {
  Access,
  AccessRefusal,
  AccessStatus,
  Application,
  RequestedRole,
} from '../data/access'
import { useAccess } from './use-access'
import { Missing, PlacePage } from '../place-page'
import type { Places } from '../places'
import { checkReason, options } from './model'
import { Requests } from './requests'
import { RoleChoice } from './role'

function ApplicationForm({
  kind,
  busy,
  refusal,
  rejected,
  submit,
  focusOnOpen,
}: {
  readonly focusOnOpen: boolean
  readonly kind: Access['kind']
  readonly busy: boolean
  readonly refusal: AccessRefusal | undefined
  readonly rejected: boolean
  readonly submit: (application: Application) => void
}) {
  const t = useMessages()
  const config = options(kind)
  const [role, setRole] = useState<RequestedRole>('viewer')
  const [reason, setReason] = useState('')
  const [first] = useState({})
  const [focus, setFocus] = useState<object>()
  const issue = checkReason(kind, reason)
  const problem =
    issue === 'required'
      ? t('accessRequired')
      : issue === 'long'
        ? t('textMost', { most: 500 })
        : issue === 'invalid'
          ? t('recordInvalid')
          : undefined
  function send() {
    if (problem !== undefined) setFocus({})
    else submit({ role, reason: reason.trim() })
  }
  return (
    <PageForm
      title={t(rejected ? 'accessRejected' : 'accessAsk')}
      unchanged={false}
      submitLabel={t('accessAsk')}
      pending={busy ? t('memberSaving') : undefined}
      error={
        refusal !== undefined && refusal !== 'invalid'
          ? t(refusal === 'key' ? 'accessKey' : 'recordFailed')
          : undefined
      }
      onSubmit={send}
    >
      <Textarea
        label={t(config.reason)}
        focusRequest={focus ?? (focusOnOpen ? first : undefined)}
        value={reason}
        onValueChange={setReason}
        error={
          refusal === 'invalid'
            ? t('recordInvalid')
            : focus
              ? problem
              : undefined
        }
      />
      {config.chooseRole && (
        <RoleChoice busy={busy} value={role} onChange={setRole} />
      )}
    </PageForm>
  )
}

export function AccessPage({
  places,
  access,
}: {
  readonly places: Places
  readonly access: Access
}) {
  const t = useMessages()
  const { answer, busy, refusal, withdraw, submit, retry } = useAccess(
    access,
    places.api,
  )
  const [today] = useState(currentDay)
  const when = useMomentTexts(today)
  const [focus] = useState({})
  const applicant = access.review !== true
  const config = options(access.kind)
  const status = answer.state === 'ready' ? answer.value : undefined
  const title =
    status === 'hidden'
      ? t(config.missing)
      : typeof status === 'object'
        ? status.name
        : undefined
  function content(value: AccessStatus) {
    if (value === 'hidden') return <Missing places={places} />
    // A successful refresh replaces this page at its original address.
    if (value === 'member')
      return (
        <EmptyState
          level={2}
          title={t('placesFailed')}
          icon="CircleAlert"
          action={{ label: t('drawerRetry'), onClick: retry }}
        />
      )
    const { request, canRequest } = value
    const rejected = request?.status === 'rejected'
    return (
      <>
        {!applicant && (
          <PageBody>
            <Requests access={access} managed={false} />
          </PageBody>
        )}
        {request?.status === 'pending' ? (
          <PageBody>
            <Block
              title={t('accessAsk')}
              description={t('accessWaiting', {
                date: when(new Date(request.createdAt)).full,
              })}
            >
              <div className="flex flex-col gap-3">
                <FormValue
                  label={t('accessReason')}
                  emptyText={t('accessNoReason')}
                >
                  {request.reason || undefined}
                </FormValue>
                {refusal !== undefined && (
                  <ErrorMessage>{t('recordFailed')}</ErrorMessage>
                )}
                <div className="flex flex-wrap items-center gap-2">
                  {access.api.withdraw && (
                    <Button
                      variant="outline"
                      focusRequest={applicant ? focus : undefined}
                      disabled={busy}
                      keepsFocus
                      onClick={() => {
                        withdraw(request)
                      }}
                    >
                      {t('accessWithdraw')}
                    </Button>
                  )}
                  <Button
                    variant="secondary"
                    focusRequest={
                      !applicant || access.api.withdraw ? undefined : focus
                    }
                    disabled={busy}
                    onClick={retry}
                  >
                    {t('accessCheck')}
                  </Button>
                </div>
              </div>
            </Block>
          </PageBody>
        ) : canRequest ? (
          <ApplicationForm
            kind={access.kind}
            busy={busy}
            refusal={refusal}
            rejected={rejected}
            submit={submit}
            focusOnOpen={applicant}
          />
        ) : (
          <EmptyState
            level={2}
            icon="User"
            title={t(rejected ? 'accessRejected' : 'accessClosed')}
            action={{ label: t('accessCheck'), onClick: retry }}
          />
        )}
      </>
    )
  }
  return (
    <PlacePage
      places={places}
      title={title}
      kind={t(config.kind)}
      answer={answer}
    >
      {content}
    </PlacePage>
  )
}
