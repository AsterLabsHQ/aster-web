import { currentDay, useLocale, useMessages, useMomentTexts } from '@aster/i18n'
import { NodeFlow } from '@aster/node-flow'
import {
  EmptyState,
  Field,
  FieldList,
  FlowSkeleton,
  isWeekend,
  Menu,
  MenuItem,
  NodeCard,
  NodeOwners,
} from '@aster/ui'
import { useState } from 'react'
import { toPerson, usePersonOf } from '../people'
import type { RecordDetail, RecordPlace, RecordType } from '../record/api'
import { peopleOf } from '../record/members'
import { useRefusalToast } from '../use-saves'
import { useViewLabels } from '../view-labels'
import type { Flow, NodeAnswer, NodesApi } from './api'
import { NodeActionDialog } from './dialog'
import {
  endsWithNext,
  needsAll,
  nextStep,
  returnTo,
  stepsOf,
  type FlowStep,
} from './graph'
import { needsOf, type NodeActionKind } from './questions'
import { cardStateOf, stateOf } from './texts'
import { useNodes } from './use-nodes'

export type RecordNodesProps = {
  readonly api: NodesApi
  readonly place: RecordPlace
  readonly detail: RecordDetail
  readonly type: RecordType
  // This person may not change anything in the project.
  readonly readOnly: boolean
  // The member who is signed in.
  readonly me: string
}

function Owners({
  flow,
  step: { definition, state },
  detail,
  me,
}: {
  flow: Flow
  step: FlowStep
} & Pick<RecordNodesProps, 'detail' | 'me'>) {
  const t = useMessages()
  const momentOf = useMomentTexts(currentDay())
  const personOf = usePersonOf(peopleOf(detail.members, me))
  const votes = flow.attempts.find(
    ({ nodeId, attempt }) =>
      nodeId === state.nodeId && attempt === state.attempt,
  )?.votes
  function confirmed(id: string) {
    if (!state.confirmedMemberIds.includes(id)) return undefined
    const vote = votes?.find(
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
    <FieldList columns={2}>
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

// The nodes that an item passes, and the card of the selected one with what this person
// can do there.
export function RecordNodes({
  api,
  place,
  detail,
  type,
  readOnly,
  me,
}: RecordNodesProps) {
  const t = useMessages()
  const locale = useLocale()
  const [today] = useState(currentDay)
  const momentOf = useMomentTexts(today)
  const personOf = usePersonOf(peopleOf(detail.members, me))
  const { joinValues } = useViewLabels()
  const { answer, moves, waiting, act } = useNodes(api, place)
  const report = useRefusalToast(t('nodeNotDone'))
  // A choice holds until the item moves on.
  const [chosen, setChosen] = useState<{ id: string; moves: number }>()
  const [sending, setSending] = useState<string>()
  const [asked, setAsked] = useState<{
    readonly kind: NodeActionKind
    readonly id: string
    readonly number: number
    readonly open: boolean
  }>()
  if (answer.state === 'loading')
    return <FlowSkeleton label={t('placesLoading')} />
  if (answer.state === 'failed')
    return (
      <EmptyState
        icon="CircleAlert"
        title={t('nodesFailed')}
        action={{ label: t('drawerRetry'), onClick: answer.onRetry }}
      />
    )
  const { flow } = answer.value
  const steps = stepsOf(flow)
  const step =
    steps.find(
      ({ state }) => chosen?.moves === moves && state.nodeId === chosen.id,
    ) ?? nextStep(steps)
  if (!step) return null
  const { definition, state } = step
  const id = state.nodeId
  const nameOf = (nodeId: string) =>
    flow.definitions.find((one) => one.id === nodeId)?.name ?? nodeId
  const busy = sending === id || (waiting?.nodeId === id && !waiting.late)
  const open = state.state === 'active' && !readOnly
  const mine =
    state.confirmedMemberIds.includes(me) && state.conclusion?.blocked !== true
  const canComplete = open && state.canSubmit === true && !mine
  const canOverride = open && state.canSubmitOverride === true && !canComplete
  const canReturn = open && (state.returnTargetNodeIds ?? []).length > 0
  async function send(current: FlowStep, action: NodeAnswer) {
    // It stays while the item moves, so the person sees what becomes of it.
    setSending(current.state.nodeId)
    const refusal = await act(current.state, action)
    setSending(undefined)
    return refusal
  }
  function ask(kind: NodeActionKind) {
    if (!step) return
    setChosen({ id, moves })
    if (needsOf(kind, flow, step, me, detail, type).nothing)
      void report(send(step, { action: 'confirm' }))
    else
      setAsked({
        kind,
        id,
        number: (asked?.number ?? 0) + 1,
        open: true,
      })
  }
  const back = returnTo(flow, state)
  const closedAt = flow.attempts.find(
    (one) => one.nodeId === id && one.attempt === state.attempt,
  )?.closedAt
  const note = back
    ? t('nodeReturned', {
        name: personOf(back.returningMemberId)?.label ?? t('panelUnknownValue'),
        node: nameOf(back.nodeId),
        reason: back.returnReason ?? '',
      })
    : state.state === 'completed' && closedAt !== undefined
      ? t('nodeCompletedOn', { time: momentOf(new Date(closedAt)).text })
      : open && mine
        ? t('nodeOthers')
        : undefined
  const blocked =
    waiting?.nodeId === id && waiting.late
      ? t('nodeStillWorking')
      : state.state === 'waiting'
        ? t('nodeHeld')
        : state.conclusion?.blocked === true
          ? t('nodeBlocked')
          : undefined
  const asking = asked && steps.find((one) => one.state.nodeId === asked.id)
  return (
    <>
      <NodeFlow
        nodes={steps.map((one) => ({
          id: one.state.nodeId,
          name: one.definition.name,
          milestone: one.definition.milestone === true,
          ...stateOf(t, one.state),
        }))}
        edges={flow.edges}
        label={t('flowWorkflow')}
        value={id}
        onValueChange={(next) => {
          setChosen({ id: next, moves })
        }}
        follows={(names) => t('flowAfter', { names: joinValues(names) })}
      >
        <NodeCard
          level={3}
          name={definition.name}
          state={cardStateOf(t, state)}
          note={note}
          blocked={blocked}
          action={
            canComplete
              ? {
                  label: endsWithNext(step, me)
                    ? t('flowComplete')
                    : t('nodeConfirm'),
                  pending: busy ? t('nodeSending') : undefined,
                  onSelect: () => {
                    ask('confirm')
                  },
                }
              : undefined
          }
          menu={
            (canReturn || canOverride) && (
              <Menu
                align="end"
                label={t('nodeMenu')}
                trigger={{
                  iconOnly: true,
                  icon: 'Ellipsis',
                  label: t('nodeMenu'),
                }}
              >
                {canReturn && (
                  <MenuItem
                    disabled={busy}
                    onSelect={() => {
                      ask('return')
                    }}
                  >
                    {t('nodeReturn')}
                  </MenuItem>
                )}
                {canOverride && (
                  <MenuItem
                    disabled={busy}
                    onSelect={() => {
                      ask('override_confirm')
                    }}
                  >
                    {t('nodeOverride')}
                  </MenuItem>
                )}
              </Menu>
            )
          }
        >
          {definition.completion !== 'automatic' && (
            <Owners flow={flow} step={step} detail={detail} me={me} />
          )}
        </NodeCard>
      </NodeFlow>
      {asked && asking && (
        <NodeActionDialog
          key={asked.number}
          kind={asked.kind}
          step={asking}
          needs={needsOf(asked.kind, flow, asking, me, detail, type)}
          detail={detail}
          type={type}
          me={me}
          page={{ locale, today, calendar: { isNonWorking: isWeekend } }}
          open={asked.open}
          onSubmit={(action) => send(asking, action)}
          onClose={() => {
            setAsked({ ...asked, open: false })
          }}
          onClosed={() => {
            setAsked(undefined)
          }}
        />
      )}
    </>
  )
}
