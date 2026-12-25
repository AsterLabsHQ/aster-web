import { currentDay, useLocale, useMomentTexts } from '@aster/i18n'
import { useMessages } from '@aster/i18n/work-items'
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
  type MenuProps,
} from '@aster/ui'
import { useRef, useState } from 'react'
import { toPerson, usePersonOf } from '../people'
import type { RecordDetail, RecordPlace, RecordType } from '../record/api'
import { peopleOf } from '../record/members'
import { useRefusalToast } from '../use-saves'
import { useViewLabels } from '../view-labels'
import type { Flow, NodesApi } from './api'
import { NodeActionDialog } from './dialog'
import {
  endsWithNext,
  hasConfirmed,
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

function mayDo(
  rights: Readonly<Record<'confirm' | 'override' | 'back', boolean>>,
  kind: NodeActionKind,
) {
  switch (kind) {
    case 'confirm':
      return rights.confirm
    case 'override_confirm':
      return rights.override
    case 'return':
      return rights.back
  }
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
  const { answer, turnOf, phaseOf, act } = useNodes(api, place, me)
  const report = useRefusalToast(t('nodeNotDone'))
  const menu = useRef<NonNullable<MenuProps['triggerRef']>['current']>(null)
  // A choice holds until this person moved the node.
  const [chosen, setChosen] = useState<{ id: string; turn: number }>()
  const [asked, setAsked] = useState<{
    readonly kind: NodeActionKind
    readonly id: string
    readonly attempt: number
    readonly number: number
    readonly open: boolean
  }>()
  if (answer.state === 'loading')
    return <FlowSkeleton label={t('placesLoading')} />
  if (answer.state === 'failed')
    return (
      <EmptyState
        icon="CircleAlert"
        alert
        title={t('nodesFailed')}
        action={{ label: t('drawerRetry'), onClick: answer.onRetry }}
      />
    )
  const flow = answer.value
  const steps = stepsOf(flow)
  const step =
    steps.find(
      ({ state: { nodeId } }) =>
        nodeId === chosen?.id && chosen.turn === turnOf(nodeId),
    ) ?? nextStep(steps, me)
  if (!step) return null
  const { definition, state } = step
  const id = state.nodeId
  const nameOf = (nodeId: string) =>
    flow.definitions.find((one) => one.id === nodeId)?.name ?? nodeId
  const phase = phaseOf(id)
  const busy = phase === 'sending' || phase === 'working'
  // What this person can do with a node now.
  function rightsOf({ state }: FlowStep) {
    const open = state.state === 'active' && !readOnly
    const confirm = open && state.canSubmit === true && !hasConfirmed(state, me)
    return {
      confirm,
      override: open && state.canSubmitOverride === true && !confirm,
      back: open && (state.returnTargetNodeIds ?? []).length > 0,
    }
  }
  const rights = rightsOf(step)
  function choose(next: string) {
    setChosen({ id: next, turn: turnOf(next) })
  }
  function ask(kind: NodeActionKind) {
    if (!step) return
    // It stays while the item moves, so the person sees what becomes of it.
    choose(id)
    if (needsOf(kind, flow, step, me, detail, type).nothing)
      void report(act(state, { action: 'confirm' }))
    else
      setAsked({
        kind,
        id,
        attempt: state.attempt,
        number: (asked?.number ?? 0) + 1,
        open: true,
      })
  }
  const back = returnTo(flow, state)
  const closedAt = flow.attempts.find(
    (one) => one.nodeId === id && one.attempt === state.attempt,
  )?.closedAt
  const note =
    state.state === 'active' && !readOnly && hasConfirmed(state, me)
      ? t('nodeOthers')
      : back
        ? t('nodeReturned', {
            name:
              personOf(back.returningMemberId)?.label ?? t('panelUnknownValue'),
            node: nameOf(back.nodeId),
            reason: back.returnReason ?? '',
          })
        : state.state === 'completed' && closedAt !== undefined
          ? t('nodeCompletedOn', { time: momentOf(new Date(closedAt)).text })
          : undefined
  const blocked =
    phase === 'late'
      ? t('nodeStillWorking')
      : busy && !rights.confirm
        ? // No button shows that something is on its way.
          t('nodeSending')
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
        edges={flow.edges.filter(({ from, to }) =>
          [from, to].every((end) =>
            steps.some((one) => one.state.nodeId === end),
          ),
        )}
        label={t('flowWorkflow')}
        value={id}
        onValueChange={choose}
        follows={(names) => t('flowAfter', { names: joinValues(names) })}
      >
        <NodeCard
          level={3}
          name={definition.name}
          state={cardStateOf(t, state)}
          note={note}
          blocked={blocked}
          action={
            rights.confirm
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
            (rights.back || rights.override) && (
              <Menu
                align="end"
                label={t('nodeMenu')}
                triggerRef={menu}
                trigger={{
                  iconOnly: true,
                  icon: 'Ellipsis',
                  label: t('nodeMenu'),
                }}
              >
                {rights.back && (
                  <MenuItem
                    disabled={busy}
                    onSelect={() => {
                      ask('return')
                    }}
                  >
                    {t('nodeReturn')}
                  </MenuItem>
                )}
                {rights.override && (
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
          ended={
            asking.state.attempt !== asked.attempt ||
            !mayDo(rightsOf(asking), asked.kind)
          }
          // The item of the menu is gone. The button keeps its own focus.
          returnFocus={asked.kind === 'confirm' ? undefined : menu}
          onSubmit={(action) => act(asking.state, action)}
          onClose={() => {
            setAsked((now) => now && { ...now, open: false })
          }}
          onClosed={() => {
            setAsked((now) => (now?.open === true ? now : undefined))
          }}
        />
      )}
    </>
  )
}
