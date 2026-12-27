import type { useMessages } from '@aster/i18n/work-items'
import type { FlowNode } from '@aster/node-flow'
import type { NodeCardProps } from '@aster/ui'
import type { NodeRefusal, NodeState } from './api'
import type { NodeActionKind, Question } from './questions'

export const completionIcon = 'CircleCheck'

type Translate = ReturnType<typeof useMessages>

export function stateOf(
  t: Translate,
  { state, finishedLate }: NodeState,
): Pick<FlowNode, 'state' | 'stateText' | 'late'> {
  switch (state) {
    case 'inactive':
      return { state: 'pending', stateText: t('nodePending') }
    case 'waiting':
      return { state, stateText: t('nodeWaiting') }
    case 'active':
      return { state, stateText: t('nodeActive') }
    case 'completed':
      return finishedLate === true
        ? { state, stateText: t('nodeLate'), late: true }
        : { state, stateText: t('nodeCompleted') }
    case 'skipped':
      return { state, stateText: t('nodeSkipped') }
  }
}

export function nodeRefusalText(t: Translate, refusal: NodeRefusal) {
  switch (refusal) {
    case 'stale':
      return t('nodeStale')
    case 'forbidden':
      return t('nodeForbidden')
    case 'gone':
      return t('recordGone')
    case 'invalid':
      return t('recordInvalid')
    case 'confirmed':
      return t('nodeAlreadyConfirmed')
    case 'unchanged':
      return t('nodeUnchanged')
    case 'workTime':
      return t('nodeWorkTime')
    case 'owners':
      return t('nodeNoOwners')
    case 'failed':
      return t('recordFailed')
  }
}

export function actionTexts(
  t: Translate,
  kind: NodeActionKind,
  name: string,
  outlook: 'ends' | 'others' | 'stays',
) {
  switch (kind) {
    case 'confirm':
      return {
        title:
          outlook === 'others'
            ? t('nodeConfirmTitle', { name })
            : t('nodeCompleteTitle', { name }),
        description:
          outlook === 'others'
            ? t('nodeConfirmDetail')
            : outlook === 'stays'
              ? t('nodeStaysDetail')
              : t('nodeCompleteDetail'),
        submitLabel: t('nodeSubmit'),
      }
    case 'override_confirm':
      return {
        title: t('nodeOverrideTitle', { name }),
        description: t('nodeOverrideDetail'),
        submitLabel: t('flowComplete'),
      }
    case 'return':
      return {
        title: t('nodeReturnTitle', { name }),
        description: t('nodeReturnDetail'),
        submitLabel: t('nodeReturnSubmit'),
      }
  }
}

export function questionTexts(t: Translate, id: Question['id']) {
  switch (id) {
    case 'target':
      return { label: t('nodeReturnTo'), placeholder: t('nodeReturnChoose') }
    case 'conclusion':
      return {
        label: t('nodeConclusion'),
        placeholder: t('nodeConclusionChoose'),
      }
    case 'overall':
      return { label: t('nodeOverall'), placeholder: t('nodeConclusionChoose') }
    case 'comment':
      return { label: t('nodeComment'), placeholder: t('formEmpty') }
    case 'reason':
      return { label: t('nodeReason'), placeholder: t('formEmpty') }
  }
}

// The state on the card of a node, without what only the graph shows.
export function cardStateOf(
  t: Translate,
  node: NodeState,
): NodeCardProps['state'] {
  const { state, stateText } = stateOf(t, node)
  const hue =
    state === 'completed' ? 'green' : state === 'active' ? 'blue' : 'gray'
  return { text: stateText, hue }
}
