import { useMessages } from '@aster/i18n/identity-settings'
import { useRefresh } from '@aster/platform'
import {
  ConfirmDialog,
  EmptyState,
  PageHeader,
  PlaceSkeleton,
  type FormDialogProps,
} from '@aster/ui'
import { useLayoutEffect, useState } from 'react'
import type {
  DirectoryApi,
  DirectoryMember,
  TenantRole,
} from '../data/directory'
import { AddMemberDialog, ChangeLoginDialog, SetupLinkDialog } from './dialogs'
import { DirectoryHeader } from './header'
import { DirectoryList } from './list'
import { useDirectory } from './use-directory'

export type DirectoryPageProps = {
  readonly api: DirectoryApi
  readonly me: string
  readonly tenantAdmin: boolean
  readonly onTitle: (title: string) => void
  readonly onBack: () => void
  readonly onHandover: (member: Pick<DirectoryMember, 'id' | 'name'>) => void
  readonly onHours: (member: Pick<DirectoryMember, 'id' | 'name'>) => void
  readonly onInvite: (opener: FormDialogProps['returnFocus']) => void
}

type Shown =
  | {
      readonly kind: 'add'
      readonly returnFocus: FormDialogProps['returnFocus']
    }
  | {
      readonly kind: 'role'
      readonly member: DirectoryMember
      readonly role: TenantRole
    }
  | {
      // `newLink` asks first, `link` makes it.
      readonly kind: 'deactivate' | 'newLink' | 'link' | 'login'
      readonly member: DirectoryMember
    }
// Each opening is a new one: a link or a login must never show up for another member.
type Opening = Shown & {
  readonly number: number
  readonly open: boolean
  // Somebody said yes to what waits until the question is gone and the focus is back.
  readonly next?: boolean
}

function NoAccess({ onBack }: { readonly onBack: () => void }) {
  const t = useMessages()
  return (
    <EmptyState
      level={2}
      icon="CircleHelp"
      title={t('placeGone')}
      description={t('placeGoneDetail')}
      action={{ label: t('shellAll'), onClick: onBack }}
    />
  )
}

function DirectoryContent({
  api,
  me,
  onBack,
  onHandover,
  onHours,
  onInvite,
}: Omit<DirectoryPageProps, 'tenantAdmin' | 'onTitle'>) {
  const t = useMessages()
  const refresh = useRefresh()
  const { answer, noteOf, changeRole, setActive, offer } = useDirectory(api)
  const [opening, setOpening] = useState<Opening>()

  function show(next: Shown) {
    // What somebody said yes to comes first.
    if (opening?.next === true) return
    setOpening({ ...next, number: (opening?.number ?? 0) + 1, open: true })
  }
  function close() {
    if (opening) setOpening({ ...opening, open: false })
  }
  function closed() {
    if (opening?.kind === 'newLink' && opening.next === true)
      setOpening({
        kind: 'link',
        member: opening.member,
        number: opening.number + 1,
        open: true,
      })
    else {
      if (opening?.kind === 'role' && opening.next === true)
        changeRole(opening.member, opening.role)
      setOpening(undefined)
    }
  }

  function questionOf(current: Opening) {
    switch (current.kind) {
      case 'role':
        return {
          title: t('directorySelfRoleTitle'),
          description: t(
            current.role === 'member'
              ? 'directorySelfPlainDetail'
              : 'directorySelfRoleDetail',
          ),
          confirmLabel: t('memberStepDownSubmit'),
        }
      case 'newLink': {
        const { name, loginActivated } = current.member
        return {
          title: t(
            loginActivated ? 'directoryResetTitle' : 'directoryInviteTitle',
            { name },
          ),
          description: t(
            loginActivated ? 'directoryResetDetail' : 'directoryInviteDetail',
          ),
          confirmLabel: t('directoryResetConfirm'),
        }
      }
      case 'deactivate': {
        const { id, kind, name } = current.member
        if (id === me)
          return {
            title: t('directoryDeactivateSelfTitle'),
            description: t('directoryDeactivateSelfDetail'),
            confirmLabel: t('directoryDeactivate'),
          }
        return {
          title: t('directoryDeactivateTitle', { name }),
          description: t(
            kind === 'agent'
              ? 'directoryDeactivateAgentDetail'
              : 'directoryDeactivateDetail',
          ),
          confirmLabel: t('directoryDeactivate'),
        }
      }
      case 'add':
      case 'link':
      case 'login':
        return undefined
    }
  }
  function confirm(current: Opening) {
    const now = current.kind === 'deactivate'
    if (now) setActive(current.member, false)
    setOpening({ ...current, open: false, next: !now })
  }

  const question = opening && questionOf(opening)
  const readyMembers = answer.state === 'ready' ? answer.value : undefined

  return (
    <>
      <DirectoryHeader
        ready={readyMembers !== undefined && readyMembers !== null}
        onInvite={onInvite}
        onAdd={(returnFocus) => {
          show({ kind: 'add', returnFocus })
        }}
      />
      {answer.state === 'loading' ? (
        <PlaceSkeleton label={t('placesLoading')} />
      ) : answer.state === 'failed' ? (
        <EmptyState
          level={2}
          icon="CircleAlert"
          title={t('placesFailed')}
          description={t('invitationFailedDetail')}
          action={{
            label: t('drawerRetry'),
            onClick: () => {
              void refresh()
            },
          }}
        />
      ) : answer.value === null ? (
        <NoAccess onBack={onBack} />
      ) : (
        <DirectoryList
          me={me}
          members={answer.value}
          noteOf={noteOf}
          offer={offer}
          onHandover={onHandover}
          onHours={onHours}
          onRoleChange={(member, role) => {
            if (member.id === me) show({ kind: 'role', member, role })
            else changeRole(member, role)
          }}
          onNewLink={(member) => {
            show({ kind: 'newLink', member })
          }}
          onChangeLogin={(member) => {
            show({ kind: 'login', member })
          }}
          onDeactivate={(member) => {
            show({ kind: 'deactivate', member })
          }}
          onActivate={(member) => {
            setActive(member, true)
          }}
        />
      )}
      {opening?.kind === 'add' && (
        <AddMemberDialog
          key={opening.number}
          api={api}
          open={opening.open}
          returnFocus={opening.returnFocus}
          onClose={close}
          onClosed={closed}
        />
      )}
      {opening?.kind === 'link' && (
        <SetupLinkDialog
          key={opening.number}
          api={api}
          member={opening.member}
          open={opening.open}
          onClose={close}
          onClosed={closed}
        />
      )}
      {opening?.kind === 'login' && (
        <ChangeLoginDialog
          key={opening.number}
          api={api}
          member={opening.member}
          open={opening.open}
          onClose={close}
          onClosed={closed}
        />
      )}
      {question && (
        <ConfirmDialog
          key={opening.number}
          tone="destructive"
          open={opening.open}
          onOpenChange={close}
          title={question.title}
          description={question.description}
          confirmLabel={question.confirmLabel}
          cancelLabel={t('stepCancel')}
          onConfirm={() => {
            confirm(opening)
          }}
          onClosed={closed}
        />
      )}
    </>
  )
}

export function DirectoryPage({
  tenantAdmin,
  onTitle,
  ...directory
}: DirectoryPageProps) {
  const t = useMessages()
  const title = t('directory')
  useLayoutEffect(() => {
    onTitle(title)
  }, [onTitle, title])

  if (!tenantAdmin)
    return (
      <>
        <PageHeader title={title} />
        <NoAccess onBack={directory.onBack} />
      </>
    )

  return (
    <DirectoryContent
      api={directory.api}
      me={directory.me}
      onBack={directory.onBack}
      onHandover={directory.onHandover}
      onHours={directory.onHours}
      onInvite={directory.onInvite}
    />
  )
}
