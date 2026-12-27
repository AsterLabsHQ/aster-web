import type { Message } from '@aster/i18n/work-items'
import { issueText } from '../transfer/texts'
import type { TypeRefusal } from './api'

const refusals: Readonly<Record<Extract<TypeRefusal, string>, Message>> = {
  stale: 'changeTypeUpdated',
  stalePreview: 'changeTypeUpdated',
  forbidden: 'recordForbidden',
  incomplete: 'changeTypeMissing',
  closed: 'recordClosed',
  invalid: 'recordInvalid',
  gone: 'recordGone',
  failed: 'recordFailed',
}

export function refusalText(reason: TypeRefusal): Message {
  return typeof reason === 'string' ? refusals[reason] : issueText(reason.issue)
}
