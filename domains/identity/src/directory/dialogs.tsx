import { currentDay, useMomentTexts } from '@aster/i18n'
import { useMessages } from '@aster/i18n/identity-settings'
import { useKept, useOnScreen, useRefresh } from '@aster/platform'
import {
  CopyField,
  EmptyState,
  FormDialog,
  FormSkeleton,
  Input,
  useToast,
  type FormDialogProps,
} from '@aster/ui'
import { useState } from 'react'
import {
  directoryReading,
  type DirectoryApi,
  type DirectoryMember,
  type DirectoryRefusal,
} from '../data/directory'
import { loginFault, nameFault, normalizeLogin } from './login'
import { loginFaultText, nameFaultText, refusalText } from './texts'
import { useSetupLink } from './use-setup-link'

type SetupLinkState = ReturnType<typeof useSetupLink>['state']

function SetupLinkBody({
  api,
  state,
  failedTitle,
}: {
  readonly api: DirectoryApi
  readonly state: SetupLinkState
  readonly failedTitle: string
}) {
  const t = useMessages()
  const momentOf = useMomentTexts(currentDay())
  const isOnScreen = useOnScreen()
  const [copied, setCopied] = useState(false)
  const [copyFailed, setCopyFailed] = useState(false)
  // The button takes the focus when it comes.
  const [focus] = useState({})

  async function copy(url: string) {
    const ok = await api.copy(url)
    if (!isOnScreen()) return
    setCopied(ok)
    setCopyFailed(!ok)
  }

  if (state.kind === 'loading')
    return <FormSkeleton single label={t('directoryLinkLoading')} />
  if (state.kind === 'failed')
    return (
      <EmptyState
        icon="CircleAlert"
        alert
        title={failedTitle}
        description={refusalText(t, state.reason)}
      />
    )
  return (
    <CopyField
      label={t('directoryLinkLabel')}
      value={state.link.url}
      copyLabel={t('directoryCopy')}
      copiedLabel={t('directoryCopied')}
      copied={copied}
      detail={t('directoryLinkExpires', {
        time: momentOf(new Date(state.link.expiresAt)).full,
      })}
      error={copyFailed ? t('directoryCopyFailed') : undefined}
      focusRequest={focus}
      onCopy={() => {
        void copy(state.link.url)
      }}
    />
  )
}

export function SetupLinkDialog({
  api,
  member,
  open,
  onClose,
  onClosed,
  returnFocus,
}: {
  readonly api: DirectoryApi
  readonly member: Pick<DirectoryMember, 'id' | 'name'>
  readonly onClose: () => void
} & Pick<FormDialogProps, 'open' | 'onClosed' | 'returnFocus'>) {
  const t = useMessages()
  const { state, retry } = useSetupLink(api, member.id)
  const failed = state.kind === 'failed'
  return (
    <FormDialog
      open={open}
      onOpenChange={onClose}
      onClosed={onClosed}
      returnFocus={returnFocus}
      title={t('directoryLinkTitle', { name: member.name })}
      description={t('directoryLinkNote')}
      submitLabel={failed ? t('drawerRetry') : t('directoryDone')}
      cancelLabel={failed ? t('close') : undefined}
      // The link before does not work any more, so nobody may leave without this one.
      pending={state.kind === 'loading' ? t('directoryLinkLoading') : undefined}
      onSubmit={failed ? retry : onClose}
    >
      <SetupLinkBody
        api={api}
        state={state}
        failedTitle={t('directoryLinkFailed')}
      />
    </FormDialog>
  )
}

export function AddMemberDialog({
  api,
  open,
  onClose,
  onClosed,
  returnFocus,
}: {
  readonly api: DirectoryApi
  readonly onClose: () => void
} & Pick<FormDialogProps, 'open' | 'onClosed' | 'returnFocus'>) {
  const t = useMessages()
  const kept = useKept(directoryReading(api))
  const refresh = useRefresh()
  const isOnScreen = useOnScreen()
  const { show } = useToast()
  const [name, setName] = useState('')
  const [login, setLogin] = useState('')
  const [checked, setChecked] = useState(false)
  const [pending, setPending] = useState(false)
  const [refusal, setRefusal] = useState<DirectoryRefusal>()
  const [focus, setFocus] = useState<{ readonly field: 'name' | 'login' }>()
  const [created, setCreated] = useState<DirectoryMember>()
  const { state, retry } = useSetupLink(api, created?.id)

  const nFault = nameFault(name)
  const lFault = loginFault(login)
  const nameError =
    refusal === 'nameInvalid'
      ? refusalText(t, refusal)
      : checked && nFault !== undefined
        ? nameFaultText(t, nFault)
        : undefined
  const loginError =
    refusal === 'loginTaken' || refusal === 'loginInvalid'
      ? refusalText(t, refusal)
      : checked && lFault !== undefined
        ? loginFaultText(t, lFault)
        : undefined
  const formError =
    refusal !== undefined &&
    refusal !== 'loginTaken' &&
    refusal !== 'loginInvalid' &&
    refusal !== 'nameInvalid'
      ? refusalText(t, refusal)
      : undefined

  async function submit() {
    if (pending) return
    setChecked(true)
    setRefusal(undefined)
    if (nFault !== undefined) {
      setFocus({ field: 'name' })
      return
    }
    if (lFault !== undefined) {
      setFocus({ field: 'login' })
      return
    }
    setPending(true)
    const result = await api.create({
      name: name.trim(),
      login: normalizeLogin(login),
    })
    if (typeof result === 'string') {
      const reason = refusalText(t, result)
      if (!isOnScreen())
        show({
          tone: 'destructive',
          title: t('memberNotAdded', { name: name.trim(), reason }),
        })
      if (result === 'forbidden') void refresh()
      setPending(false)
      setChecked(false)
      setRefusal(result)
      if (result === 'loginTaken' || result === 'loginInvalid')
        setFocus({ field: 'login' })
      else if (result === 'nameInvalid') setFocus({ field: 'name' })
      return
    }
    kept.change((all) =>
      all === null
        ? null
        : [...all.filter(({ id }) => id !== result.id), result],
    )
    void refresh()
    setPending(false)
    setCreated(result)
  }

  if (created !== undefined) {
    const failed = state.kind === 'failed'
    return (
      <FormDialog
        open={open}
        onOpenChange={onClose}
        onClosed={onClosed}
        returnFocus={returnFocus}
        title={t('directoryLinkTitle', { name: created.name })}
        description={t('directoryLinkNote')}
        submitLabel={failed ? t('drawerRetry') : t('directoryDone')}
        cancelLabel={failed ? t('close') : undefined}
        pending={
          state.kind === 'loading' ? t('directoryLinkLoading') : undefined
        }
        onSubmit={failed ? retry : onClose}
      >
        <SetupLinkBody
          api={api}
          state={state}
          failedTitle={t('directoryAddedLinkFailed', { name: created.name })}
        />
      </FormDialog>
    )
  }

  return (
    <FormDialog
      open={open}
      onOpenChange={onClose}
      onClosed={onClosed}
      returnFocus={returnFocus}
      title={t('directoryAdd')}
      description={t('directoryAddDetail')}
      submitLabel={t('membersAddSubmit')}
      cancelLabel={t('stepCancel')}
      pending={pending ? t('membersAddPending') : undefined}
      error={formError}
      onSubmit={() => {
        void submit()
      }}
    >
      <Input
        label={t('directoryName')}
        value={name}
        onChange={(value) => {
          setName(value)
          if (refusal === 'nameInvalid') setRefusal(undefined)
        }}
        error={nameError}
        focusRequest={focus?.field === 'name' ? focus : undefined}
      />
      <Input
        label={t('directoryLogin')}
        value={login}
        onChange={(value) => {
          setLogin(value)
          if (refusal === 'loginTaken' || refusal === 'loginInvalid')
            setRefusal(undefined)
        }}
        error={loginError}
        focusRequest={focus?.field === 'login' ? focus : undefined}
      />
    </FormDialog>
  )
}

export function ChangeLoginDialog({
  api,
  member,
  open,
  onClose,
  onClosed,
  returnFocus,
}: {
  readonly api: DirectoryApi
  readonly member: Pick<DirectoryMember, 'id' | 'name' | 'login'>
  readonly onClose: () => void
} & Pick<FormDialogProps, 'open' | 'onClosed' | 'returnFocus'>) {
  const t = useMessages()
  const kept = useKept(directoryReading(api))
  const refresh = useRefresh()
  const isOnScreen = useOnScreen()
  const { show } = useToast()
  const [login, setLogin] = useState(member.login ?? '')
  const [checked, setChecked] = useState(false)
  const [pending, setPending] = useState(false)
  const [refusal, setRefusal] = useState<DirectoryRefusal>()
  const [focus, setFocus] = useState<object>()

  const lFault = loginFault(login)
  const loginError =
    refusal === 'loginTaken' || refusal === 'loginInvalid'
      ? refusalText(t, refusal)
      : checked && lFault !== undefined
        ? loginFaultText(t, lFault)
        : undefined
  const formError =
    refusal !== undefined &&
    refusal !== 'loginTaken' &&
    refusal !== 'loginInvalid'
      ? refusalText(t, refusal)
      : undefined

  async function submit() {
    if (pending) return
    setChecked(true)
    setRefusal(undefined)
    if (lFault !== undefined) {
      setFocus({})
      return
    }
    setPending(true)
    const result = await api.setLogin(member.id, normalizeLogin(login))
    if (typeof result === 'string') {
      if (!isOnScreen())
        show({
          tone: 'destructive',
          title: t('directoryNotChanged', { name: member.name }),
          detail: refusalText(t, result),
        })
      // The list may show the member as they were.
      if (result !== 'loginTaken' && result !== 'loginInvalid') void refresh()
      setPending(false)
      setChecked(false)
      setRefusal(result)
      if (result === 'loginTaken' || result === 'loginInvalid') setFocus({})
      return
    }
    kept.change((all) =>
      all === null
        ? null
        : all.map((one) => (one.id === result.id ? result : one)),
    )
    await refresh()
    if (isOnScreen()) onClose()
  }

  return (
    <FormDialog
      open={open}
      onOpenChange={onClose}
      onClosed={onClosed}
      returnFocus={returnFocus}
      title={t('directoryChangeLogin')}
      description={t('directoryChangeLoginDetail', { name: member.name })}
      submitLabel={t('composerSave')}
      cancelLabel={t('stepCancel')}
      pending={pending ? t('memberSaving') : undefined}
      error={formError}
      onSubmit={() => {
        void submit()
      }}
    >
      <Input
        label={t('directoryLogin')}
        value={login}
        onChange={(value) => {
          setLogin(value)
          if (refusal === 'loginTaken' || refusal === 'loginInvalid')
            setRefusal(undefined)
        }}
        error={loginError}
        focusRequest={focus}
      />
    </FormDialog>
  )
}
