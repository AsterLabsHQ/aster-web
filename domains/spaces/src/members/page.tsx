import { useMessages } from '@aster/i18n/space-settings'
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
import { Requests } from '../access/requests'
import type { AccessApi } from '../data/access'
import {
  projectGroup,
  spaceGroup,
  type Group,
  type Member,
  type MembersApi,
} from '../data/members'
import { ProjectGate, SpaceGate } from '../pages'
import { PlacePage } from '../place-page'
import type { Places } from '../places'
import { AddMembersDialog } from './add-dialog'
import { roleText, type Role } from './texts'
import { useMembers, type Note } from './use-members'

type Frame = {
  readonly places: Places
  readonly api: MembersApi
  readonly requests: AccessApi
  // The member who is signed in.
  readonly me: string
  readonly spaceId: string
}

// What needs a second thought. Without a role, the person goes.
type Question<Some> = { readonly member: Member<Some>; readonly role?: Some }

function Members<Some extends Role>({
  me,
  requests,
  group,
  members,
  noteOf,
  onRoleChange,
  onRemove,
}: {
  readonly me: string
  readonly requests: AccessApi
  readonly group: Group<Some>
  readonly members: readonly Member<Some>[]
  readonly noteOf: (id: string) => Note<Some>
  readonly onRoleChange: (member: Member<Some>, role: Some) => void
  readonly onRemove: (member: Member<Some>) => void
}) {
  const t = useMessages()
  const [query, setQuery] = useState('')
  const part = query.trim().toLocaleLowerCase()
  const found = members.filter(({ name }) =>
    name.toLocaleLowerCase().includes(part),
  )
  const you = t('memberYou')
  const rows = found.map(({ id, name, role, kind, disabled }) => ({
    id,
    name,
    role,
    agent: kind === 'agent',
    detail: disabled ? t('memberDisabled') : undefined,
    note: id === me ? you : undefined,
    // What happens to the member goes first.
    ...noteOf(id),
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
                remove: {
                  label: (name) => t('memberRemoveOne', { name }),
                  onRemove: (id) => {
                    of(id, onRemove)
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

function MembersPage<Some extends Role>({
  places,
  requests,
  me,
  group,
  mark,
  onLeft,
}: Pick<Frame, 'places' | 'me' | 'requests'> & {
  readonly group: Group<Some>
  readonly mark?: ReactNode
  readonly onLeft: () => void
}) {
  const t = useMessages()
  const { answer, noteOf, change, remove } = useMembers(group)
  const [adding, setAdding] =
    useState<Pick<FormDialogProps, 'open' | 'returnFocus'>>()
  const [question, setQuestion] = useState<Question<Some>>()
  // The text stays while the dialog fades out.
  const [answered, setAnswered] = useState<'no' | 'yes'>()
  function act({ member: { id }, role }: Question<Some>) {
    if (role !== undefined) change(id, role)
    // Without its member, this page would only say that it is gone.
    else remove(id, id === me ? onLeft : undefined)
  }
  function ask(next: Question<Some>) {
    // The last one still fades out.
    if (question && answered === 'yes') act(question)
    setQuestion(next)
    setAnswered(undefined)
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
        {(members) => (
          <Members
            me={me}
            requests={requests}
            group={group}
            members={members}
            noteOf={noteOf}
            onRoleChange={(member, role) => {
              // Nobody gives up the rights by accident.
              if (member.id === me && member.role === 'admin')
                ask({ member, role })
              else change(member.id, role)
            }}
            onRemove={(member) => {
              ask({ member })
            }}
          />
        )}
      </PlacePage>
      {adding && (
        <AddMembersDialog
          group={group}
          open={adding.open}
          returnFocus={adding.returnFocus}
          onClose={() => {
            setAdding({ ...adding, open: false })
          }}
          // The next opening starts with an empty form.
          onClosed={() => {
            setAdding(undefined)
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
          // Not earlier, so that the focus is in the row when the row goes.
          onClosed={() => {
            setQuestion(undefined)
            if (answered === 'yes') act(question)
          }}
        />
      )}
    </>
  )
}

export function SpaceMembersPage({
  places,
  api,
  requests,
  me,
  spaceId,
}: Frame) {
  return (
    <SpaceGate places={places} spaceId={spaceId}>
      {(space, mark) => (
        <MembersPage
          key={spaceId}
          requests={requests}
          places={places}
          me={me}
          mark={mark}
          group={spaceGroup(api, space)}
          onLeft={places.links.spaces.onFollow}
        />
      )}
    </SpaceGate>
  )
}

export function ProjectMembersPage({
  places,
  api,
  requests,
  me,
  spaceId,
  projectId,
}: Omit<Frame, 'spaceId'> & {
  readonly spaceId: string | undefined
  readonly projectId: string
}) {
  return (
    <ProjectGate places={places} spaceId={spaceId} projectId={projectId} review>
      {(workspace, mark) => (
        <MembersPage
          key={projectId}
          requests={requests}
          places={places}
          me={me}
          mark={mark}
          group={projectGroup(api, workspace)}
          onLeft={places.links.space(workspace.project.spaceId).onFollow}
        />
      )}
    </ProjectGate>
  )
}
