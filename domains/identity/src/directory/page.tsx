import { useLocale, useMessages } from '@aster/i18n'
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

type Question =
  | {
      readonly kind: 'role'
      readonly member: DirectoryMember
      readonly role: TenantRole
    }
  | { readonly kind: 'deactivate'; readonly member: DirectoryMember }
  | { readonly kind: 'resetLink'; readonly member: DirectoryMember }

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
  onGetLink,
  onResetLink,
  onChangeLogin,
  onDeactivate,
  onActivate,
}: {
  readonly me: string
  readonly members: readonly DirectoryMember[]
  readonly noteOf: (id: string) => DirectoryNote
  readonly onRoleChange: (member: DirectoryMember, role: TenantRole) => void
  readonly onGetLink: (member: DirectoryMember) => void
  readonly onResetLink: (member: DirectoryMember) => void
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
                if (member.loginActivated) onResetLink(member)
                else onGetLink(member)
              }}
            >
              {t(
                member.loginActivated
                  ? 'directoryResetLink'
                  : 'directoryInviteLink',
              )}
            </MenuItem>
          )}
          {human && (
            <MenuItem
              icon="Pencil"
              onSelect={() => {
                onChangeLogin(member)
              }}
            >
              {t('directoryChangeLogin')}
            </MenuItem>
          )}
          {human && <MenuSeparator />}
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
                roleLabel: (name) => t('memberRoleOf', { name }),
                onRoleChange: (id, role) => {
                  of(id, (member) => {
                    onRoleChange(member, role)
                  })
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
  const [adding, setAdding] =
    useState<Pick<FormDialogProps, 'open' | 'returnFocus'>>()
  const [linkDialog, setLinkDialog] = useState<{
    readonly member: DirectoryMember
    readonly open: boolean
  }>()
  const [loginDialog, setLoginDialog] = useState<{
    readonly member: DirectoryMember
    readonly open: boolean
  }>()
  const [question, setQuestion] = useState<Question>()
  const [answered, setAnswered] = useState<'no' | 'yes'>()

  function ask(next: Question) {
    if (question && answered === 'yes') act(question)
    setQuestion(next)
    setAnswered(undefined)
  }

  function act(current: Question) {
    if (current.kind === 'role') changeRole(current.member.id, current.role)
    else if (current.kind === 'deactivate') setActive(current.member.id, false)
    else setLinkDialog({ member: current.member, open: true })
  }

  function questionText(current: Question) {
    if (current.kind === 'role')
      return {
        title: t('directorySelfRoleTitle'),
        description: t('directorySelfRoleDetail'),
        confirmLabel: t('memberStepDownSubmit'),
      }
    if (current.kind === 'resetLink')
      return {
        title: t('directoryResetTitle', { name: current.member.name }),
        description: t('directoryResetDetail'),
        confirmLabel: t('directoryResetConfirm'),
      }
    if (current.member.id === me)
      return {
        title: t('directoryDeactivateSelfTitle'),
        description: t('directoryDeactivateSelfDetail'),
        confirmLabel: t('directoryDeactivate'),
      }
    return {
      title: t('directoryDeactivateTitle', { name: current.member.name }),
      description: t('directoryDeactivateDetail'),
      confirmLabel: t('directoryDeactivate'),
    }
  }

  const text = question && questionText(question)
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
                setAdding({
                  open: true,
                  returnFocus: { current: currentTarget },
                })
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
            if (member.id === me) ask({ kind: 'role', member, role })
            else changeRole(member.id, role)
          }}
          onGetLink={(member) => {
            setLinkDialog({ member, open: true })
          }}
          onResetLink={(member) => {
            ask({ kind: 'resetLink', member })
          }}
          onChangeLogin={(member) => {
            setLoginDialog({ member, open: true })
          }}
          onDeactivate={(member) => {
            ask({ kind: 'deactivate', member })
          }}
          onActivate={(member) => {
            setActive(member.id, true)
          }}
        />
      )}
      {adding && (
        <AddMemberDialog
          api={api}
          open={adding.open}
          returnFocus={adding.returnFocus}
          onClose={() => {
            setAdding({ ...adding, open: false })
          }}
          onClosed={() => {
            setAdding(undefined)
          }}
        />
      )}
      {linkDialog && (
        <SetupLinkDialog
          api={api}
          member={linkDialog.member}
          open={linkDialog.open}
          onClose={() => {
            setLinkDialog({ ...linkDialog, open: false })
          }}
          onClosed={() => {
            setLinkDialog(undefined)
          }}
        />
      )}
      {loginDialog && (
        <ChangeLoginDialog
          api={api}
          member={loginDialog.member}
          open={loginDialog.open}
          onClose={() => {
            setLoginDialog({ ...loginDialog, open: false })
          }}
          onClosed={() => {
            setLoginDialog(undefined)
          }}
        />
      )}
      {question && text && (
        <ConfirmDialog
          tone="destructive"
          open={answered === undefined}
          onOpenChange={() => {
            setAnswered('no')
          }}
          title={text.title}
          description={text.description}
          confirmLabel={text.confirmLabel}
          cancelLabel={t('stepCancel')}
          onConfirm={() => {
            setAnswered('yes')
          }}
          onClosed={() => {
            setQuestion(undefined)
            if (answered === 'yes') act(question)
          }}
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
