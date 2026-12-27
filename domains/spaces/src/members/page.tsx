import { useMessages } from '@aster/i18n/space-settings'
import { Button, ConfirmDialog, type FormDialogProps } from '@aster/ui'
import { useState, type ReactNode } from 'react'
import type { AccessApi } from '../data/access'
import {
  projectGroup,
  spaceGroup,
  type Group,
  type Member,
  type MembersApi,
  type Person,
} from '../data/members'
import type { Workspace } from '../data/places'
import { ProjectGate, SpaceGate } from '../pages'
import { PlacePage } from '../place-page'
import type { Places } from '../places'
import { AddMembersDialog } from './add-dialog'
import { Members } from './list'
import type { Role } from './texts'
import { useMembers } from './use-members'

type Frame = {
  readonly places: Places
  readonly api: MembersApi
  readonly requests: AccessApi
  // The member who is signed in.
  readonly me: string
  readonly spaceId: string
}

type Question<Some> = {
  readonly member: Member<Some>
  // The question stays while the dialog fades out.
  readonly answer?: boolean
} & (
  | { readonly kind: 'role'; readonly role: Some }
  | { readonly kind: 'remove' | 'handover' }
)

function MembersPage<Some extends Role>({
  places,
  requests,
  me,
  group,
  mark,
  onLeft,
  onHandover,
}: Pick<Frame, 'places' | 'me' | 'requests'> & {
  readonly group: Group<Some>
  readonly mark?: ReactNode
  readonly onLeft: () => void
  readonly onHandover?: (member: Person) => void
}) {
  const t = useMessages()
  const { answer, noteOf, change, remove } = useMembers(group)
  const [adding, setAdding] =
    useState<Pick<FormDialogProps, 'open' | 'returnFocus'>>()
  const [question, setQuestion] = useState<Question<Some>>()
  function act(action: Question<Some>) {
    const { member } = action
    if (action.kind === 'role') change(member.id, action.role)
    else if (action.kind === 'handover') onHandover?.(member)
    // Without its member, this page would only say that it is gone.
    else
      remove(member.id, member.id === me ? onLeft : undefined, () => {
        if (member.kind !== 'human' || !onHandover) return
        // A late refusal must not replace a newer confirmation.
        setQuestion((current) => current ?? { kind: 'handover', member })
      })
  }
  function ask(next: Question<Some>) {
    // The last one still fades out.
    if (question?.answer === true) act(question)
    setQuestion(next)
  }
  function questionText({ member: { id, name }, kind }: Question<Some>) {
    const place = { name: group.name }
    if (kind === 'handover')
      return {
        title: t('memberHandoverTitle', { name }),
        description: t('memberHandoverDetail'),
        confirmLabel: t('memberHandover'),
      }
    if (kind === 'role')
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
  function confirmation(current: Question<Some>) {
    const text = questionText(current)
    const props = {
      title: text.title,
      description: text.description,
      confirmLabel: text.confirmLabel,
      open: current.answer === undefined,
      cancelLabel: t('stepCancel'),
      onOpenChange: () => {
        setQuestion({ ...current, answer: false })
      },
      onConfirm: () => {
        setQuestion({ ...current, answer: true })
      },
      // Put focus in the row before removal can take it away.
      onClosed: () => {
        setQuestion(undefined)
        if (current.answer === true) act(current)
      },
    }
    return current.kind === 'handover' ? (
      <ConfirmDialog {...props} />
    ) : (
      <ConfirmDialog {...props} tone="destructive" />
    )
  }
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
            onHandover={onHandover}
            onRoleChange={(member, role) => {
              // Nobody gives up the rights by accident.
              if (member.id === me && member.role === 'admin')
                ask({ kind: 'role', member, role })
              else change(member.id, role)
            }}
            onRemove={(member) => {
              ask({ kind: 'remove', member })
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
      {group.managed && question && confirmation(question)}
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
  onHandover,
}: Omit<Frame, 'spaceId'> & {
  readonly spaceId: string | undefined
  readonly projectId: string
  readonly onHandover: (workspace: Workspace, member: Person) => void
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
          onHandover={({ id, name }) => {
            onHandover(workspace, { id, name })
          }}
          onLeft={places.links.space(workspace.project.spaceId).onFollow}
        />
      )}
    </ProjectGate>
  )
}
