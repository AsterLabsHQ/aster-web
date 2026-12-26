import { useLocale } from '@aster/i18n'
import { useMessages } from '@aster/i18n/identity-settings'
import { useRefresh } from '@aster/platform'
import {
  Button,
  ConfirmDialog,
  EmptyState,
  MemberList,
  MenuItem,
  MenuSeparator,
  PageBody,
  PageHeader,
  PlaceSkeleton,
  SearchField,
  Tag,
  ViewFilters,
  type FormDialogProps,
  type MemberTag,
} from '@aster/ui'
import { useLayoutEffect, useState } from 'react'
import {
  sortDirectoryMembers,
  tenantRoles,
  type DirectoryApi,
  type DirectoryMember,
  type TenantRole,
} from '../data/directory'
import { AddMemberDialog, ChangeLoginDialog, SetupLinkDialog } from './dialogs'
import { roleText } from './texts'
import { useDirectory, type DirectoryNote } from './use-directory'

export type DirectoryPageProps = {
  readonly api: DirectoryApi
  readonly me: string
  readonly tenantAdmin: boolean
  readonly onTitle: (title: string) => void
  readonly onBack: () => void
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

function DirectoryList({
  me,
  members,
  noteOf,
  onRoleChange,
  onNewLink,
  onChangeLogin,
  onDeactivate,
  onActivate,
}: {
  readonly me: string
  readonly members: readonly DirectoryMember[]
  readonly noteOf: (id: string) => DirectoryNote
  readonly onRoleChange: (member: DirectoryMember, role: TenantRole) => void
  readonly onNewLink: (member: DirectoryMember) => void
  readonly onChangeLogin: (member: DirectoryMember) => void
  readonly onDeactivate: (member: DirectoryMember) => void
  readonly onActivate: (member: DirectoryMember) => void
}) {
  const t = useMessages()
  const locale = useLocale()
  const [query, setQuery] = useState('')
  const sorted = sortDirectoryMembers(members, locale)
  const part = query.trim().toLocaleLowerCase()
  const found =
    part === ''
      ? sorted
      : sorted.filter(
          ({ name, login }) =>
            name.toLocaleLowerCase().includes(part) ||
            login?.toLocaleLowerCase().includes(part) === true,
        )
  const isOwner = members.find(({ id }) => id === me)?.tenantRole === 'owner'
  const you = t('memberYou')

  function tagsOf(member: DirectoryMember): readonly MemberTag[] | undefined {
    const tags: MemberTag[] = []
    if (member.kind === 'agent')
      tags.push({ label: t('directoryAgent'), hue: 'gray', agent: true })
    if (member.status === 'left')
      tags.push({ label: t('directoryLeft'), hue: 'gray' })
    else if (member.status === 'suspended' || !member.active)
      tags.push({ label: t('directorySuspended'), hue: 'red' })
    else if (member.kind === 'human' && !member.loginActivated)
      tags.push({ label: t('directoryPending'), hue: 'yellow' })
    return tags.length > 0 ? tags : undefined
  }

  function menuOf(member: DirectoryMember) {
    if (member.status === 'left') return undefined
    const human = member.kind === 'human'
    return {
      label: t('directoryActionsOf', { name: member.name }),
      items: (
        <>
          {human && member.active && member.login !== null && (
            <MenuItem
              icon="Link"
              onSelect={() => {
                onNewLink(member)
              }}
            >
              {t(
                member.loginActivated
                  ? 'directoryResetLink'
                  : 'directoryInviteLink',
              )}
            </MenuItem>
          )}
          {human && member.active && (
            <MenuItem
              icon="Pencil"
              onSelect={() => {
                onChangeLogin(member)
              }}
            >
              {t('directoryChangeLogin')}
            </MenuItem>
          )}
          {human && member.active && <MenuSeparator />}
          {member.active ? (
            <MenuItem
              tone="destructive"
              onSelect={() => {
                onDeactivate(member)
              }}
            >
              {t('directoryDeactivate')}
            </MenuItem>
          ) : (
            <MenuItem
              onSelect={() => {
                onActivate(member)
              }}
            >
              {t('directoryActivate')}
            </MenuItem>
          )}
        </>
      ),
    }
  }

  const rows = found.map((member) => ({
    id: member.id,
    name: member.name,
    agent: member.kind === 'agent',
    detail:
      member.kind === 'human' && member.login !== null
        ? member.login
        : undefined,
    role: member.tenantRole,
    roleEditable: member.status !== 'left',
    note: member.id === me ? you : undefined,
    tags: tagsOf(member),
    menu: menuOf(member),
    ...noteOf(member.id),
  }))

  function of(id: string, act: (member: DirectoryMember) => void) {
    const member = members.find((one) => one.id === id)
    if (member) act(member)
  }

  return (
    <PageBody>
      <ViewFilters>
        <SearchField
          label={t('directorySearch')}
          placeholder={t('directorySearch')}
          clearLabel={t('viewClearSearch')}
          value={query}
          onValueChange={setQuery}
        />
        <Tag hue="gray">{t('directoryCount', { count: members.length })}</Tag>
      </ViewFilters>
      <MemberList
        label={t('directory')}
        members={rows}
        roles={tenantRoles.map((value) => ({ value, ...roleText(t, value) }))}
        edit={
          isOwner
            ? {
                role: {
                  label: (name) => t('memberRoleOf', { name }),
                  onChange: (id, role) => {
                    of(id, (member) => {
                      onRoleChange(member, role)
                    })
                  },
                },
              }
            : undefined
        }
        empty={
          <EmptyState
            level={2}
            icon="User"
            title={t(members.length === 0 ? 'membersNone' : 'gridNoMatches')}
          />
        }
      />
    </PageBody>
  )
}

function DirectoryContent({
  api,
  me,
  onBack,
}: Pick<DirectoryPageProps, 'api' | 'me' | 'onBack'>) {
  const t = useMessages()
  const refresh = useRefresh()
  const { answer, noteOf, changeRole, setActive } = useDirectory(api)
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
      <PageHeader
        title={t('directory')}
        actions={
          readyMembers !== undefined &&
          readyMembers !== null && (
            <Button
              icon="Plus"
              variant="primary"
              onClick={({ currentTarget }) => {
                show({ kind: 'add', returnFocus: { current: currentTarget } })
              }}
            >
              {t('directoryAdd')}
            </Button>
          )
        }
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
  api,
  me,
  tenantAdmin,
  onTitle,
  onBack,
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
        <NoAccess onBack={onBack} />
      </>
    )

  return <DirectoryContent api={api} me={me} onBack={onBack} />
}
