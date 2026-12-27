import type { Message } from '@aster/i18n/work-items'
import { issueText } from '../transfer/texts'
import type { MoveRefusal } from './api'

const refusals: Readonly<Record<Extract<MoveRefusal, string>, Message>> = {
  stale: 'moveUpdated',
  stalePreview: 'moveUpdated',
  forbidden: 'moveForbidden',
  incomplete: 'moveMissing',
  closed: 'recordClosed',
  invalid: 'recordInvalid',
  gone: 'recordGone',
  failed: 'recordFailed',
  conflict: 'moveConflict',
}
export function refusalText(reason: MoveRefusal) {
  return typeof reason === 'string'
    ? refusals[reason]
    : issueText(reason.issue, 'moveBlocked')
}
