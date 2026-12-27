import { currentDay, useMomentTexts } from '@aster/i18n'
import { useMessages } from '@aster/i18n/work-items'
import { Field, FieldList, NodeOwners } from '@aster/ui'
import { toPerson, usePersonOf } from '../people'
import { peopleOf } from '../record/members'
import type { Flow } from './api'
import { needsAll, type FlowStep } from './graph'
import type { RecordDetail } from '../record/api'

export function Owners({
  flow,
  step: { definition, state },
  detail,
  me,
}: {
  readonly flow: Flow
  readonly step: FlowStep
  readonly detail: RecordDetail
  readonly me: string
}) {
  const t = useMessages()
  const momentOf = useMomentTexts(currentDay())
  const personOf = usePersonOf(peopleOf(detail.members, me))
  const votes = flow.attempts.find(
    ({ nodeId, attempt }) =>
      nodeId === state.nodeId && attempt === state.attempt,
  )?.votes
  function confirmed(id: string) {
    if (!state.confirmedMemberIds.includes(id)) return undefined
    const vote = votes?.findLast(
      ({ memberId, revokedAt }) => memberId === id && revokedAt === undefined,
    )
    return vote
      ? t('nodeConfirmedOn', {
          time: momentOf(new Date(vote.confirmedAt)).text,
        })
      : t('nodeConfirmed')
  }
  const ids = state.assigneeIds ?? []
  const all = needsAll(definition)
  function ownerOf(id: string) {
    const person = personOf(id)
    return {
      id,
      person: person
        ? toPerson(person)
        : { memberId: id, name: t('panelUnknownValue') },
      confirmed: confirmed(id),
    }
  }
  return (
    <FieldList>
      <Field label={t('nodeOwners')} emptyText={t('formEmpty')}>
        <NodeOwners
          owners={ids.map(ownerOf)}
          progress={
            all && ids.length > 1
              ? t('nodeProgress', {
                  done: ids.filter((id) =>
                    state.confirmedMemberIds.includes(id),
                  ).length,
                  count: ids.length,
                })
              : undefined
          }
          emptyText={t('boardUnassigned')}
        />
      </Field>
    </FieldList>
  )
}
