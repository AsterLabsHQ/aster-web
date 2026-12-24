import { currentDay, useMessages, useMomentTexts } from '@aster/i18n'
import { useKept, useOnScreen, useRefresh } from '@aster/platform'
import {
  CopyField,
  EmptyState,
  FormDialog,
  Input,
  Spinner,
  type FormDialogProps,
} from '@aster/ui'
import { useEffect, useState } from 'react'
import {
  directoryReading,
  type DirectoryApi,
  type DirectoryMember,
  type DirectoryRefusal,
  type SetupLink,
} from '../data/directory'
import { loginFault, nameFault, normalizeLogin } from './login'
import { loginFaultText, nameFaultText, refusalText } from './texts'

type LinkState =
  | { readonly kind: 'loading' }
  | { readonly kind: 'ready'; readonly link: SetupLink }
  | { readonly kind: 'failed'; readonly reason: DirectoryRefusal }

// Secret setup link lives only in local state and clears when the dialog unmounts.
function SetupLinkBody({
  api,
  memberId,
  name,
  added,
}: {
  readonly api: DirectoryApi
  readonly memberId: string
  readonly name: string
  readonly added: boolean
}) {
  const t = useMessages()
  const momentOf = useMomentTexts(currentDay())
  const isOnScreen = useOnScreen()
  const [attempt, setAttempt] = useState(0)
  const [state, setState] = useState<LinkState>({ kind: 'loading' })
  const [copied, setCopied] = useState(false)
  const [copyFailed, setCopyFailed] = useState(false)
  const [focus, setFocus] = useState<object>()

  useEffect(() => {
    let active = true
    void api.issuePasswordSetup(memberId).then((result) => {
      if (!active) return
      if (typeof result === 'string') {
        setState({ kind: 'failed', reason: result })
      } else {
        setState({ kind: 'ready', link: result })
        setFocus({})
      }
    })
    return () => {
      active = false
    }
  }, [api, memberId, attempt])

  async function copy(url: string) {
    const ok = await api.copy(url)
    if (!isOnScreen()) return
    setCopied(ok)
    setCopyFailed(!ok)
  }

  if (state.kind === 'loading')
    return <Spinner label={t('directoryLinkLoading')} />
  if (state.kind === 'failed')
    return (
      <EmptyState
        icon="CircleAlert"
        alert
        title={
          added
            ? t('directoryAddedLinkFailed', { name })
            : t('directoryLinkFailed')
        }
        description={refusalText(t, state.reason)}
        action={{
          label: t('drawerRetry'),
          onClick: () => {
            setCopied(false)
            setCopyFailed(false)
            setState({ kind: 'loading' })
            setAttempt((count) => count + 1)
          },
        }}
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
  return (
    <FormDialog
      open={open}
      onOpenChange={onClose}
      onClosed={onClosed}
      returnFocus={returnFocus}
      title={t('directoryLinkTitle', { name: member.name })}
      description={t('directoryLinkNote')}
      submitLabel={t('directoryDone')}
      onSubmit={onClose}
    >
      <SetupLinkBody
        api={api}
        memberId={member.id}
        name={member.name}
        added={false}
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
  const [name, setName] = useState('')
  const [login, setLogin] = useState('')
  const [checked, setChecked] = useState(false)
  const [pending, setPending] = useState(false)
  const [refusal, setRefusal] = useState<DirectoryRefusal>()
  const [focus, setFocus] = useState<{ readonly field: 'name' | 'login' }>()
  const [created, setCreated] = useState<DirectoryMember>()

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
    if (!isOnScreen()) return
    if (typeof result === 'string') {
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

  if (created !== undefined)
    return (
      <FormDialog
        open={open}
        onOpenChange={onClose}
        onClosed={onClosed}
        returnFocus={returnFocus}
        title={t('directoryLinkTitle', { name: created.name })}
        description={t('directoryLinkNote')}
        submitLabel={t('directoryDone')}
        onSubmit={onClose}
      >
        <SetupLinkBody
          api={api}
          memberId={created.id}
          name={created.name}
          added={true}
        />
      </FormDialog>
    )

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
        label={t('placeName')}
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
    if (!isOnScreen()) return
    if (typeof result === 'string') {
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
