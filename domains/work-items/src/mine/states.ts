import type { Message, useMessages } from '@aster/i18n/work-items'
import {
  handlingStates,
  type HandlingState,
  type MyWorkItem,
  type WorkPage,
} from './api'

type Counts = NonNullable<WorkPage['summary']>
const states: Record<
  HandlingState,
  { readonly name: Message; readonly count: (counts: Counts) => number }
> = {
  waiting_for_me: {
    name: 'mineWaitingForMe',
    count: ({ waitingForMe }) => waitingForMe,
  },
  in_progress: {
    name: 'mineAssigned',
    count: ({ inProgress }) => inProgress,
  },
  waiting_for_others: {
    name: 'mineWaitingForOthers',
    count: ({ waitingForOthers }) => waitingForOthers,
  },
  pending_execution: {
    name: 'minePending',
    count: ({ pendingExecution }) => pendingExecution,
  },
  frozen: { name: 'mineFrozen', count: ({ frozen }) => frozen },
}

export function toggled(
  chosen: readonly HandlingState[],
  state: HandlingState,
) {
  return handlingStates.filter(
    (one) => chosen.includes(one) !== (one === state),
  )
}

export function isHandlingState(value: string): value is HandlingState {
  return Object.hasOwn(states, value)
}

// The filters that make a difference. One state alone would only repeat the list,
// but a chosen one stays, so that it can be left again.
export function stateFilters(
  counts: Counts | undefined,
  chosen: readonly HandlingState[],
  t: ReturnType<typeof useMessages>,
) {
  if (!counts) return []
  const present = handlingStates.filter(
    (state) => states[state].count(counts) > 0 || chosen.includes(state),
  )
  if (present.length < 2 && chosen.length === 0) return []
  return present.map((state) => ({
    id: state,
    name: t('mineStateCount', {
      state: t(states[state].name),
      count: states[state].count(counts),
    }),
  }))
}

// What a node still waits for. An ordinary assignment needs no word of its own.
export function stateOf(
  reasons: MyWorkItem['reasons'],
  t: ReturnType<typeof useMessages>,
) {
  const state = handlingStates.find(
    (one) =>
      one !== 'in_progress' &&
      reasons.some(({ handlingState }) => handlingState === one),
  )
  return state && t(states[state].name)
}
