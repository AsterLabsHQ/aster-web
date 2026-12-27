import { useLocale } from '@aster/i18n'
import { useMessages } from '@aster/i18n/identity-settings'
import {
  Block,
  Button,
  Description,
  EmptyState,
  MemberList,
  MenuItem,
  MenuSeparator,
  PageBody,
  SearchField,
  Tag,
  ViewFilters,
  type MemberTag,
} from '@aster/ui'
import { useState } from 'react'
import {
  sortDirectoryMembers,
  tenantRoles,
  type DirectoryMember,
  type TenantRole,
} from '../data/directory'
import { roleText } from './texts'
import type { DirectoryNote } from './use-directory'

export function DirectoryList({
  me,
  members,
  noteOf,
  offer,
  onHandover,
  onHours,
  onRoleChange,
  onNewLink,
  onChangeLogin,
  onDeactivate,
  onActivate,
}: {
  readonly me: string
  readonly members: readonly DirectoryMember[]
  readonly noteOf: (id: string) => DirectoryNote
  readonly offer: {
    readonly id: string | undefined
    readonly dismiss: () => void
  }
  readonly onHandover: (member: Pick<DirectoryMember, 'id' | 'name'>) => void
  readonly onHours: (member: Pick<DirectoryMember, 'id' | 'name'>) => void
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
  const deactivated = members.find(
    (member) =>
      member.id === offer.id &&
      !member.active &&
      member.status !== 'left' &&
      member.kind === 'human',
  )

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
          {member.active && (
            <>
              <MenuItem
                icon="Clock"
                onSelect={() => {
                  onHours({ id: member.id, name: member.name })
                }}
              >
                {t('directoryHours')}
              </MenuItem>
              <MenuSeparator />
            </>
          )}
          {human && !member.active && (
            <MenuItem
              onSelect={() => {
                onHandover({ id: member.id, name: member.name })
              }}
            >
              {t('directoryHandover')}
            </MenuItem>
          )}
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
      {deactivated && (
        <Block
          title={t('directoryHandoverTitle', { name: deactivated.name })}
          actions={
            <>
              <Button
                variant="outline"
                onClick={() => {
                  onHandover({ id: deactivated.id, name: deactivated.name })
                }}
              >
                {t('directoryHandover')}
              </Button>
              <Button variant="ghost" onClick={offer.dismiss}>
                {t('close')}
              </Button>
            </>
          }
        >
          <Description>{t('directoryHandoverDetail')}</Description>
        </Block>
      )}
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
