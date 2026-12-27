import type { useMessages } from '@aster/i18n/project-settings'
import type { Refusal } from './api'

const texts = {
  // Somebody else removed what the person edited.
  missing: 'partGone',
  stale: 'definitionStale',
  repreview: 'definitionRepreview',
  forbidden: 'definitionForbidden',
  gone: 'definitionGone',
  invalidDefault: 'issueDefault',
  invalidGroups: 'issueGroups',
  invalidField: 'issueFieldSettings',
  invalidOption: 'issueOptionSettings',
  invalidStatus: 'issueStatus',
  invalidNode: 'issueNodeSettings',
  invalidWorkflowRule: 'issueRule',
  invalidWorkflowCondition: 'issueWorkflowCondition',
  refused: 'definitionRefused',
  failed: 'definitionFailed',
} as const satisfies Record<Refusal | 'missing', string>

export function refusalText(
  t: ReturnType<typeof useMessages>,
  refusal: Refusal | 'missing',
) {
  return t(texts[refusal])
}
