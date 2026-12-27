import { useMessages } from '@aster/i18n/space-settings'
import {
  EmptyState,
  MemberList,
  MenuItem,
  MenuSeparator,
  PageBody,
  SearchField,
  ViewFilters,
} from '@aster/ui'
import { useState } from 'react'
import { Requests } from '../access/requests'
import type { AccessApi } from '../data/access'
import type { Group, Member, Person } from '../data/members'
import { roleText, type Role } from './texts'
import type { Note } from './use-members'

export function Members<Some extends Role>({
  me,
  requests,
  group,
  members,
  noteOf,
  onRoleChange,
  onRemove,
  onHandover,
}: {
  readonly me: string
  readonly requests: AccessApi
  readonly group: Group<Some>
  readonly members: readonly Member<Some>[]
  readonly noteOf: (id: string) => Note<Some>
  readonly onRoleChange: (member: Member<Some>, role: Some) => void
  readonly onRemove: (member: Member<Some>) => void
  readonly onHandover: ((member: Person) => void) | undefined
}) {
  const t = useMessages()
  const [query, setQuery] = useState('')
  const part = query.trim().toLocaleLowerCase()
  const found = members.filter(({ name }) =>
    name.toLocaleLowerCase().includes(part),
  )
  const you = t('memberYou')
  function menuOf(member: Member<Some>) {
    if (!group.managed || !onHandover) return undefined
    return {
      label: t('memberActionsOf', { name: member.name }),
      items: (
        <>
          {member.kind === 'human' && (
            <>
              <MenuItem
                onSelect={() => {
                  onHandover(member)
                }}
              >
                {t('memberHandover')}
              </MenuItem>
              <MenuSeparator />
            </>
          )}
          <MenuItem
            tone="destructive"
            onSelect={() => {
              onRemove(member)
            }}
          >
            {t(member.id === me ? 'memberLeaveSubmit' : 'panelRemoveItem')}
          </MenuItem>
        </>
      ),
    }
  }
  const rows = found.map((member) => ({
    id: member.id,
    name: member.name,
    role: member.role,
    agent: member.kind === 'agent',
    detail: member.disabled ? t('memberDisabled') : undefined,
    note: member.id === me ? you : undefined,
    menu: menuOf(member),
    // What happens to the member goes first.
    ...noteOf(member.id),
  }))
  function of(id: string, act: (member: Member<Some>) => void) {
    const member = members.find((one) => one.id === id)
    if (member) act(member)
  }
  return (
    <PageBody>
      <Requests
        access={{ kind: group.kind, id: group.id, api: requests }}
        managed={group.managed}
      />
      <ViewFilters>
        <SearchField
          label={t('gridFilterPeople')}
          placeholder={t('gridFilterPeople')}
          clearLabel={t('viewClearSearch')}
          value={query}
          onValueChange={setQuery}
        />
      </ViewFilters>
      <MemberList
        label={t('members')}
        members={rows}
        roles={group.roles.all.map((value) => ({
          value,
          ...roleText(t, group.kind, value),
        }))}
        edit={
          group.managed
            ? {
                role: {
                  label: (name) => t('memberRoleOf', { name }),
                  onChange: (id, role) => {
                    of(id, (member) => {
                      onRoleChange(member, role)
                    })
                  },
                },
                ...(!onHandover && {
                  remove: {
                    label: (name: string) => t('memberRemoveOne', { name }),
                    onRemove: (id: string) => {
                      of(id, onRemove)
                    },
                  },
                }),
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
