import { useMessages } from '@aster/i18n/work-items'
import type { Reading } from '@aster/platform'
import type {
  RecordCreateForm,
  RecordMember,
  RecordRefusal,
  RecordsApi,
} from '../record/api'

export type Needed = {
  readonly form: RecordCreateForm
  readonly members: readonly RecordMember[]
}

export function formReading(
  { readCreateForm, members }: Pick<RecordsApi, 'readCreateForm' | 'members'>,
  projectId: string,
  typeId: string,
): Reading<Needed> {
  return {
    kind: 'detail',
    name: ['create-form', projectId, typeId],
    staleTime: 0,
    read: async (signal) => {
      const [form, people] = await Promise.all([
        readCreateForm(projectId, typeId, signal),
        members(projectId, signal),
      ])
      return { form, members: people }
    },
  }
}

export function useRefusals() {
  const t = useMessages()
  return (refusal: RecordRefusal) => {
    switch (refusal) {
      case 'stale':
        return t('createStale')
      case 'forbidden':
        return t('createForbidden')
      case 'incomplete':
        return t('createIncomplete')
      case 'closed':
        return t('recordClosed')
      case 'invalid':
        return t('recordInvalid')
      case 'gone':
        return t('placeGone')
      case 'failed':
        return t('recordFailed')
    }
  }
}
