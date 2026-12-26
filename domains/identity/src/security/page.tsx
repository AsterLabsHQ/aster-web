import { currentDay, useMomentTexts } from '@aster/i18n'
import { useMessages } from '@aster/i18n/identity-settings'
import type { Answer } from '@aster/platform'
import {
  ActionList,
  Block,
  Button,
  ConfirmDialog,
  EmptyState,
  ErrorMessage,
  Spinner,
  type ActionRow,
  type FormDialogProps,
} from '@aster/ui'
import { useState } from 'react'
import {
  useSecurity,
  type DeviceSession,
  type Removal,
  type SecurityApi,
  type SecurityRefusal,
} from '../data/security'
import { providerFailure } from './callback'
import { deviceName, passwordSession, questionText, refusalText } from './texts'

type Security = ReturnType<typeof useSecurity>
type Request = Removal & {
  readonly trigger: NonNullable<FormDialogProps['returnFocus']>
}
type Ask = (request: Request) => void

function Waiting({
  answer,
}: {
  readonly answer: Exclude<Answer<unknown>, { state: 'ready' }>
}) {
  const t = useMessages()
  return answer.state === 'loading' ? (
    <Spinner label={t('placesLoading')} />
  ) : (
    <EmptyState
      alert
      icon="CircleAlert"
      title={t('placesFailed')}
      description={t('invitationFailedDetail')}
      action={{ label: t('drawerRetry'), onClick: answer.onRetry }}
    />
  )
}

function Devices({
  signedIn,
  ask,
}: Pick<Security, 'signedIn'> & { readonly ask: Ask }) {
  const t = useMessages()
  const when = useMomentTexts(currentDay())
  if (signedIn.state !== 'ready') return <Waiting answer={signedIn} />

  const others = signedIn.value.some((session) => !session.current)
  function row(session: DeviceSession): ActionRow {
    const { id, current, signedInAt, expiresAt } = session
    const time = when(new Date(signedInAt)).full
    return {
      id,
      icon: current ? 'CircleCheck' : 'Clock',
      ...deviceName(t, session, time, when(new Date(expiresAt)).full),
      actionLabel: current
        ? others
          ? t('deviceEndOthers')
          : undefined
        : t('deviceEnd'),
      actionAriaLabel: current ? undefined : t('deviceEndLabel', { time }),
      onAction: ({ currentTarget }) => {
        const trigger = { current: currentTarget }
        ask(
          current
            ? { kind: 'others', trigger }
            : { kind: 'session', id, time, trigger },
        )
      },
    }
  }
  return (
    <ActionList
      title={t('devicesTitle')}
      label={t('devicesTitle')}
      rows={signedIn.value.map(row)}
    />
  )
}

function Methods({
  providers,
  connect,
  ask,
}: Pick<Security, 'providers' | 'connect'> & { readonly ask: Ask }) {
  const t = useMessages()
  const when = useMomentTexts(currentDay())
  const [starting, setStarting] = useState<string>()
  const [issue, setIssue] = useState<{ id: string; reason: SecurityRefusal }>()
  async function start(id: string) {
    if (starting !== undefined) return
    setIssue(undefined)
    setStarting(id)
    const reason = await connect(id)
    if (reason !== undefined) setIssue({ id, reason })
    setStarting(undefined)
  }
  if (providers.state !== 'ready') return <Waiting answer={providers} />
  const rows: ActionRow[] = providers.value.map(
    ({ id, name, active, linkedAt }) => ({
      id,
      name,
      icon: linkedAt === undefined ? 'Link' : 'CircleCheck',
      meta:
        linkedAt === undefined
          ? t('methodNotConnected')
          : t('methodConnected', { time: when(new Date(linkedAt)).full }),
      detail: active ? undefined : t('methodInactive'),
      actionLabel: t(
        linkedAt === undefined ? 'methodConnect' : 'methodDisconnect',
      ),
      actionAriaLabel:
        linkedAt === undefined
          ? t('methodConnectLabel', { name })
          : t('methodDisconnectLabel', { name }),
      onAction: ({ currentTarget }) => {
        if (linkedAt === undefined) void start(id)
        else
          ask({ kind: 'link', id, name, trigger: { current: currentTarget } })
      },
      pending: starting === id ? t('methodConnecting') : undefined,
      error: issue?.id === id ? refusalText(t, issue.reason) : undefined,
    }),
  )
  return (
    <ActionList
      title={t('methodsTitle')}
      label={t('methodsTitle')}
      rows={rows}
      empty={t('methodEmpty')}
    />
  )
}

function RemovalDialog({
  action,
  remove,
  onClosed,
}: Pick<Security, 'remove'> & {
  readonly action: Request
  readonly onClosed: (confirmed: boolean) => void
}) {
  const t = useMessages()
  const text = questionText(t, action)
  const [open, setOpen] = useState(true)
  const [pending, setPending] = useState(false)
  const [confirmed, setConfirmed] = useState(false)
  const [error, setError] = useState<SecurityRefusal>()
  async function confirm() {
    if (!open || pending) return
    setError(undefined)
    setPending(true)
    const reason = await remove(action)
    setError(reason)
    setPending(false)
    setConfirmed(reason === undefined)
    setOpen(reason !== undefined)
  }
  return (
    <ConfirmDialog
      tone="destructive"
      returnFocus={action.trigger}
      open={open}
      title={text.title}
      description={text.description}
      confirmLabel={text.confirm}
      cancelLabel={t('stepCancel')}
      pending={pending ? t('memberSaving') : undefined}
      error={error === undefined ? undefined : refusalText(t, error)}
      onOpenChange={() => {
        setOpen(false)
      }}
      onConfirm={() => {
        void confirm()
      }}
      onClosed={() => {
        onClosed(confirmed)
      }}
    />
  )
}

export function SecuritySection({
  api,
  openProvider,
  openPassword,
  signInError,
}: {
  readonly api: SecurityApi
  readonly openProvider: (url: string) => void
  readonly openPassword: (
    trigger: NonNullable<FormDialogProps['returnFocus']>,
    onChanged: () => void,
  ) => void
  readonly signInError: string | undefined
}) {
  const t = useMessages()
  const { signedIn, providers, connect, remove, removed, passwordChanged } =
    useSecurity(api, openProvider)
  const [action, setAction] = useState<Request>()
  return (
    <div className="flex flex-col gap-6">
      {signInError !== undefined && (
        <ErrorMessage>{providerFailure(t, signInError)}</ErrorMessage>
      )}
      {signedIn.state === 'ready' && signedIn.value.some(passwordSession) && (
        <Block
          title={t('signInPassword')}
          description={t('passwordChangeDetail')}
        >
          <div className="flex">
            <Button
              icon="Pencil"
              onClick={({ currentTarget }) => {
                openPassword({ current: currentTarget }, passwordChanged)
              }}
            >
              {t('passwordChangeTitle')}
            </Button>
          </div>
        </Block>
      )}
      <Devices signedIn={signedIn} ask={setAction} />
      <Methods providers={providers} connect={connect} ask={setAction} />
      {action && (
        <RemovalDialog
          action={action}
          remove={remove}
          onClosed={(confirmed) => {
            setAction(undefined)
            // Restore focus before the row disappears, so ActionList can move it.
            if (confirmed) removed(action)
          }}
        />
      )}
    </div>
  )
}
