import { useMessages } from '@aster/i18n/work-items'
import { useAnswer } from '@aster/platform'
import {
  ConfirmDialog,
  FormDialog,
  FormSkeleton,
  type FormDialogProps,
} from '@aster/ui'
import type { EditorPage } from '../fields/kind'
import type { FilesApi } from '../files/api'
import { FilesScope } from '../files/scope'
import { useFileDesk } from '../files/use-desk'
import type {
  RecordChange,
  RecordMember,
  RecordPlace,
  RecordsApi,
  RecordType,
} from '../record/api'
import { statusOptions, stepForm, toRecordChange } from '../record/definition'
import { toMention } from '../record/members'
import { StepDialog } from '../step-form'
import type { WorkItemPeople } from '../types'

type AskStep = {
  readonly kind: 'step'
  readonly place: RecordPlace
  readonly revision: string
  readonly to: string
  readonly answer: (change: RecordChange | undefined) => void
}
export type MovePrompt =
  | AskStep
  | {
      readonly kind: 'archive'
      readonly count: number
      readonly answer: (accepted: boolean) => void
    }
export type MoveContext = {
  readonly prompt: MovePrompt
  readonly api: Pick<RecordsApi, 'readStep'> & { readonly files: FilesApi }
  readonly page: EditorPage
  readonly people: WorkItemPeople
  readonly members: readonly RecordMember[]
  readonly type: RecordType
  readonly returnFocus: FormDialogProps['returnFocus']
}

// Only steps with a form need to read the pinned workflow.
function PinnedStep({
  prompt,
  context,
}: {
  prompt: AskStep
  context: MoveContext
}) {
  const t = useMessages()
  const { place, revision, to, answer } = prompt
  const { api, type, page, people, members, returnFocus } = context
  const desk = useFileDesk(api.files, place.projectId)
  const detail = useAnswer({
    kind: 'detail',
    name: ['step', place.projectId, place.recordId, revision],
    staleTime: 0,
    read: (signal) => api.readStep(place, signal),
    select: (record) => record,
  })
  const record = detail.state === 'ready' ? detail.value : undefined
  const status = record && statusOptions(record).find((one) => one.id === to)
  const form = record && stepForm(to, record, type)
  function close() {
    answer(undefined)
  }
  if (!record || !status || !form)
    return (
      <FormDialog
        open
        returnFocus={returnFocus}
        title={t('boardMoveTo')}
        description={t('gridStatus')}
        submitLabel={t('stepCancel')}
        onSubmit={close}
        onOpenChange={close}
        error={
          detail.state === 'loading'
            ? undefined
            : t(detail.state === 'failed' ? 'recordFailed' : 'stepMoved')
        }
      >
        {detail.state === 'loading' && (
          <FormSkeleton label={t('itemsLoading')} />
        )}
      </FormDialog>
    )
  return (
    <FilesScope scope={{ api: api.files, desk, ...place }}>
      <StepDialog
        status={status}
        form={form}
        before={form.values}
        moved={record.revision !== revision || record.hasNodeFlow === true}
        returnFocus={returnFocus}
        page={page}
        people={people}
        mentions={members.map(toMention)}
        onClose={close}
        onSubmit={(values) => {
          const change = toRecordChange({ record, fields: type.fields }, type, {
            status: to,
            from: form.from,
            values,
          })
          if (change === 'moved') return Promise.resolve(t('stepMoved'))
          if (!change) return Promise.resolve(t('itemsBothDates'))
          answer(change)
          return Promise.resolve(undefined)
        }}
      />
    </FilesScope>
  )
}

export default function MoveDialog({ context }: { context: MoveContext }) {
  const { prompt } = context
  const t = useMessages()
  if (prompt.kind === 'step')
    return (
      <PinnedStep
        key={prompt.place.recordId}
        prompt={prompt}
        context={context}
      />
    )
  return (
    <ConfirmDialog
      open
      title={t('itemsArchiveMove')}
      description={t('itemsArchiveCount', { count: prompt.count })}
      confirmLabel={t('itemsMoveArchive')}
      cancelLabel={t('stepCancel')}
      returnFocus={context.returnFocus}
      onOpenChange={() => {
        prompt.answer(false)
      }}
      onConfirm={() => {
        prompt.answer(true)
      }}
    />
  )
}
