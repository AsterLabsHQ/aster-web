import { useMessages } from '@aster/i18n'
import { useAnswer, useRefresh } from '@aster/platform'
import {
  EmptyState,
  FormDialog,
  FormSkeleton,
  RadioGroup,
  SearchSelect,
  type FormDialogProps,
} from '@aster/ui'
import { useState } from 'react'
import { candidatesReading, type Group } from '../data/members'
import { refusalText, roleText, type Role } from './texts'

type Chosen = {
  readonly kind: 'person'
  readonly id: string
  readonly label: string
}
function toChosen({ id, label }: Pick<Chosen, 'id' | 'label'>): Chosen {
  return { kind: 'person', id, label }
}

export function AddMembersDialog<Some extends Role>({
  group,
  open,
  onClose,
  returnFocus,
}: {
  readonly group: Group<Some>
  readonly open: boolean
  readonly onClose: () => void
} & Pick<FormDialogProps, 'returnFocus'>) {
  const t = useMessages()
  const refresh = useRefresh()
  const candidates = useAnswer({
    ...candidatesReading(group),
    select: (people) =>
      people.map(({ id, name }) => toChosen({ id, label: name })),
  })
  const [people, setPeople] = useState<readonly Chosen[]>([])
  const [role, setRole] = useState(group.roles.usual)
  const [pending, setPending] = useState(false)
  // Why the form was not sent, or how far it came.
  const [problem, setProblem] = useState<{
    readonly field?: string
    readonly form?: string
    readonly focus?: object
  }>({})
  async function add() {
    setPending(true)
    // One after the other: those who are in stay in, also when the next one fails.
    for (const [index, { id, label }] of people.entries()) {
      const result = await group.api.set(group.id, id, role)
      if (typeof result === 'string') {
        setPeople(people.slice(index))
        setProblem({
          form: t('memberNotAdded', {
            name: label,
            reason: refusalText(t, result),
          }),
        })
        if (index > 0) await refresh()
        setPending(false)
        return
      }
    }
    await refresh()
    onClose()
  }
  function submit() {
    if (people.length > 0) {
      setProblem({})
      void add()
    } else setProblem({ field: t('memberNobody'), focus: {} })
  }
  return (
    <FormDialog
      open={open}
      onOpenChange={onClose}
      returnFocus={returnFocus}
      title={t('membersAdd')}
      description={t('membersAddTo', { name: group.name })}
      submitLabel={t('membersAddSubmit')}
      cancelLabel={t('stepCancel')}
      pending={pending ? t('membersAddPending') : undefined}
      blocked={candidates.state !== 'ready'}
      error={problem.form}
      onSubmit={submit}
    >
      {candidates.state === 'failed' ? (
        <EmptyState
          icon="CircleAlert"
          alert
          title={t('membersFailed')}
          action={{ label: t('drawerRetry'), onClick: candidates.onRetry }}
        />
      ) : candidates.state === 'loading' ? (
        <FormSkeleton label={t('placesLoading')} />
      ) : (
        <>
          <SearchSelect
            multiple
            label={t('membersPeople')}
            placeholder={t('membersChoose')}
            disabled={pending}
            items={candidates.value}
            labels={{
              search: t('gridFilterPeople'),
              empty: t(
                candidates.value.length === 0
                  ? 'membersEverybody'
                  : 'gridNoMatches',
              ),
              searching: t('gridSearching'),
              failed: t('gridSearchFailed'),
              clear: t('gridClearSelection'),
              overflowText: (count) => t('gridMore', { count }),
              overflowLabel: (count) => t('avatarOverflow', { count }),
            }}
            value={people}
            onValueChange={(next) => {
              setProblem({})
              setPeople(next.map(toChosen))
            }}
            error={problem.field}
            focusRequest={problem.focus}
          />
          <RadioGroup
            layout="cards"
            label={t('memberRole')}
            value={role}
            disabled={pending}
            onValueChange={setRole}
            options={group.roles.all.map((value) => ({
              value,
              ...roleText(t, group.kind, value),
            }))}
          />
        </>
      )}
    </FormDialog>
  )
}
