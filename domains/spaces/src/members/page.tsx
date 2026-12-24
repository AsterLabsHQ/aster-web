import { useMessages } from '@aster/i18n'
import {
  Button,
  ConfirmDialog,
  EmptyState,
  MemberList,
  PageBody,
  SearchField,
  ViewFilters,
  type FormDialogProps,
} from '@aster/ui'
import { useState, type ReactNode } from 'react'
import type { Group, Member, MembersApi } from '../data/members'
import { ProjectGate, SpaceGate } from '../pages'
import { PlacePage } from '../place-page'
import type { Places } from '../places'
import { AddMembersDialog } from './add-dialog'
import { roleText, type Role } from './texts'
import { useMembers } from './use-members'

type Frame = {
  readonly places: Places
  readonly api: MembersApi
  // The member who is signed in.
  readonly me: string
  readonly spaceId: string
}

// What needs a second thought. Without a role, the person goes.
type Question<Some> = { readonly member: Member<Some>; readonly role?: Some }

function MembersPage<Some extends Role>({
  places,
  me,
  group,
  mark,
  onLeft,
}: Pick<Frame, 'places' | 'me'> & {
  readonly group: Group<Some>
  readonly mark?: ReactNode
  readonly onLeft: () => void
}) {
  const t = useMessages()
  const { answer, noteOf, change, remove } = useMembers(group)
  const [query, setQuery] = useState('')
  const [adding, setAdding] = useState<
    Pick<FormDialogProps, 'open' | 'returnFocus'> & { readonly time: number }
  >()
  const [question, setQuestion] = useState<Question<Some>>()
  const [asked, setAsked] = useState(false)
  function ask(next: Question<Some>) {
    setQuestion(next)
    setAsked(true)
  }
  function questionText({ member: { id, name }, role }: Question<Some>) {
    const place = { name: group.name }
    if (role !== undefined)
      return {
        title: t('memberStepDown', place),
        description: t('memberStepDownDetail'),
        confirmLabel: t('memberStepDownSubmit'),
      }
    if (id === me)
      return {
        title: t('memberLeave', place),
        description: t('memberLeaveDetail'),
        confirmLabel: t('memberLeaveSubmit'),
      }
    return {
      title: t('memberRemove', { name }),
      description: t(
        group.kind === 'space'
          ? 'memberRemoveOfSpace'
          : 'memberRemoveOfProject',
      ),
      confirmLabel: t('panelRemoveItem'),
    }
  }
  const text = question && questionText(question)
  return (
    <>
      <PlacePage
        places={places}
        title={t('membersOf', { name: group.name })}
        kind={t('members')}
        mark={mark}
        actions={
          group.managed && (
            <Button
              icon="Plus"
              variant="primary"
              onClick={({ currentTarget }) => {
                setAdding({
                  open: true,
                  // Each opening starts with an empty form.
                  time: (adding?.time ?? 0) + 1,
                  returnFocus: { current: currentTarget },
                })
              }}
            >
              {t('membersAdd')}
            </Button>
          )
        }
        answer={answer}
      >
        {(members) => {
          const part = query.trim().toLocaleLowerCase()
          const found = members.filter(({ name }) =>
            name.toLocaleLowerCase().includes(part),
          )
          return (
            <PageBody>
              <ViewFilters>
                <SearchField
                  label={t('gridFilterPeople')}
                  placeholder={t('gridFilterPeople')}
                  clearLabel={t('viewClearSearch')}
                  value={query}
                  onValueChange={setQuery}
                />
              </ViewFilters>
              {found.length === 0 ? (
                <EmptyState
                  level={2}
                  icon="User"
                  title={t(part === '' ? 'membersNone' : 'gridNoMatches')}
                />
              ) : (
                <MemberList
                  label={t('members')}
                  members={found.map((member) => {
                    const { role, pending, error } = noteOf(member.id)
                    return {
                      id: member.id,
                      name: member.name,
                      role: role ?? member.role,
                      note: member.id === me ? t('memberYou') : undefined,
                      pending,
                      error,
                    }
                  })}
                  roles={group.roles.map((value) => ({
                    value,
                    ...roleText(t, group.kind, value),
                  }))}
                  edit={
                    group.managed
                      ? {
                          roleLabel: (name) => t('memberRoleOf', { name }),
                          removeLabel: (name) => t('memberRemoveOne', { name }),
                          onRoleChange: (id, role) => {
                            const member = members.find((one) => one.id === id)
                            // Nobody gives up the rights by accident.
                            if (member && id === me && member.role === 'admin')
                              ask({ member, role })
                            else void change(id, role)
                          },
                          onRemove: (id) => {
                            const member = members.find((one) => one.id === id)
                            if (member) ask({ member })
                          },
                        }
                      : undefined
                  }
                />
              )}
            </PageBody>
          )
        }}
      </PlacePage>
      {adding && (
        <AddMembersDialog
          key={adding.time}
          group={group}
          open={adding.open}
          returnFocus={adding.returnFocus}
          onClose={() => {
            setAdding({ ...adding, open: false })
          }}
        />
      )}
      {question && text && (
        <ConfirmDialog
          tone="destructive"
          open={asked}
          onOpenChange={setAsked}
          title={text.title}
          description={text.description}
          confirmLabel={text.confirmLabel}
          cancelLabel={t('stepCancel')}
          onConfirm={() => {
            setAsked(false)
            const { member, role } = question
            if (role !== undefined) void change(member.id, role)
            // Without its member, this page would only say that it is gone.
            else void remove(member.id, member.id === me ? onLeft : undefined)
          }}
        />
      )}
    </>
  )
}

export function SpaceMembersPage({ places, api, me, spaceId }: Frame) {
  return (
    <SpaceGate places={places} spaceId={spaceId}>
      {({ id, name, role }, mark) => (
        <MembersPage
          key={id}
          places={places}
          me={me}
          mark={mark}
          group={{
            kind: 'space',
            id,
            name,
            api: api.space,
            roles: ['admin', 'member'],
            usual: 'member',
            managed: role === 'admin',
          }}
          onLeft={places.links.spaces.onFollow}
        />
      )}
    </SpaceGate>
  )
}

export function ProjectMembersPage({
  places,
  api,
  me,
  spaceId,
  projectId,
}: Frame & { readonly projectId: string }) {
  return (
    <ProjectGate places={places} spaceId={spaceId} projectId={projectId}>
      {({ project: { id, name }, role }, mark) => (
        <MembersPage
          key={id}
          places={places}
          me={me}
          mark={mark}
          group={{
            kind: 'project',
            id,
            name,
            api: api.project,
            roles: ['admin', 'editor', 'viewer'],
            usual: 'editor',
            managed: role === 'admin',
          }}
          onLeft={places.links.space(spaceId).onFollow}
        />
      )}
    </ProjectGate>
  )
}
