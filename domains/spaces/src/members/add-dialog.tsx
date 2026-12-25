import { useMessages } from '@aster/i18n/spaces'
import { useAnswer, useOnScreen, useRefresh } from '@aster/platform'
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
  onClosed,
  returnFocus,
}: {
  readonly group: Group<Some>
  readonly onClose: () => void
} & Pick<FormDialogProps, 'open' | 'onClosed' | 'returnFocus'>) {
  const t = useMessages()
  const refresh = useRefresh()
  const isOnScreen = useOnScreen()
  const candidates = useAnswer({
    ...candidatesReading(group),
    select: (people) =>
      people.map(({ id, name }) => toChosen({ id, label: name })),
  })
  const [chosen, setChosen] = useState<readonly Chosen[]>([])
  const [role, setRole] = useState(group.roles.usual)
  const [pending, setPending] = useState(false)
  // Why the form was not sent, or how far it came.
  const [problem, setProblem] = useState<{
    readonly field?: string
    readonly form?: string
    readonly focus?: object
  }>({})
  // Somebody else can add or remove a person while the form is open.
  const people =
    candidates.state === 'ready'
      ? chosen.filter(({ id }) => candidates.value.some((one) => one.id === id))
      : chosen
  async function add() {
    setPending(true)
    // One after the other: those who are in stay in, also when the next one fails.
    for (const entry of people.entries()) {
      const [index, { id, label }] = entry
      if (!isOnScreen()) return
      const result = await group.api.set(group.id, id, role)
      if (typeof result === 'string') {
        setChosen(people.slice(index))
        setProblem({
          form: t('memberNotAdded', {
            name: label,
            reason: refusalText(t, result),
          }),
        })
        await refresh()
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
      onClosed={onClosed}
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
          action={{
            label: t('drawerRetry'),
            onClick: () => {
              // The button goes, and the field takes the focus when it comes.
              setProblem({ focus: {} })
              candidates.onRetry()
            },
          }}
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
              setChosen(next.map(toChosen))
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
