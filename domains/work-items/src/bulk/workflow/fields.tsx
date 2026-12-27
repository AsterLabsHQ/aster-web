import { useMessages } from '@aster/i18n/bulk'
import {
  ActionList,
  Button,
  Description,
  ErrorMessage,
  FormDialogStep,
  FormGroup,
  FormSkeleton,
} from '@aster/ui'
import { FilesScope } from '../../files/scope'
import { useFileDesk, type FileDesk } from '../../files/use-desk'
import { FormField } from '../../form-fields'
import { toMention } from '../../record/members'
import { directLimit } from '../model'
import { GroupChoice, Items } from './choice'
import type { WorkflowProps } from './props'
import type { useWorkflowGroups } from './read'
import { useWorkflow } from './use-workflow'

export type { WorkflowProps } from './props'

type FieldsProps = {
  source: WorkflowProps
  state: ReturnType<typeof useWorkflow>
}

function WorkflowForms({
  source,
  state,
  desk,
}: FieldsProps & { desk: FileDesk }) {
  const t = useMessages()
  const { api, projectId, members, schema, page } = source
  const { entry, plan } = state
  const mentions = members.map(toMention)
  return (
    <>
      {plan.forms.length > 0 && <Description>{t('bulkFlowKeep')}</Description>}
      {plan.forms.map(({ id, recordId, form, fields, rows }) => (
        <FilesScope
          key={id}
          scope={{ projectId, recordId, api: api.files, desk }}
        >
          <FormGroup label={form.name}>
            {(plan.forms.length > 1 || rows.length !== source.rows.length) && (
              <Items rows={rows} />
            )}
            {fields.map((field) => (
              <FormField
                key={field.id}
                field={field}
                page={page}
                people={schema.people}
                mentions={mentions}
                value={entry.values.get(field.id)}
                error={entry.errorOf(field)}
                focusRequest={entry.focusOf(field)}
                onChange={(value) => {
                  entry.change(field.id, value)
                }}
              />
            ))}
          </FormGroup>
        </FilesScope>
      ))}
      {plan.lacking.length > 0 && (
        <ErrorMessage>
          {t('bulkFlowMissing', {
            fields: new Intl.ListFormat(page.locale).format(plan.lacking),
          })}
        </ErrorMessage>
      )}
    </>
  )
}

function Choices({ source, state }: FieldsProps) {
  const t = useMessages()
  const { selected } = state.plan
  return selected.map((decision, index) => {
    const { group, option } = decision
    const { typeName, workflow } = group
    const label =
      workflow !== undefined
        ? t('timelineLinkSummary', { value: typeName, summary: workflow })
        : selected.length > 1
          ? t('bulkFlowGroup', { type: typeName, number: String(index + 1) })
          : typeName
    const controls = state.choice(decision)
    return (
      <GroupChoice
        key={group.key}
        group={group}
        option={option}
        label={label}
        node={source.mode === 'node'}
        reason={controls.reason}
        focus={controls.focus}
        error={controls.error}
        disabled={source.disabled}
        onSelect={controls.select}
        onReason={controls.explain}
      />
    )
  })
}

export function WorkflowFields(
  props: WorkflowProps & {
    readonly answer: ReturnType<typeof useWorkflowGroups>
  },
) {
  const t = useMessages()
  const state = useWorkflow(props, props.answer)
  const desk = useFileDesk(props.api.files, props.projectId)
  const { answer, first, stale, moved, invalid, plan } = state
  const { title, open, onClose, review, error, disabled, reload } = props
  if (review !== undefined && review !== null && review !== false) return review
  const over = props.mode === 'node' && plan.steps.length > directLimit
  const ready = answer.state === 'ready' && !moved
  const problem = over
    ? t('bulkDirectOnly')
    : moved
      ? t('bulkFlowChanged')
      : answer.state === 'failed'
        ? t('bulkFlowFailed')
        : invalid
          ? t('bulkFlowDates')
          : undefined
  return (
    <FormDialogStep
      open={open}
      title={title}
      description={t('bulkFlowIntro')}
      submitLabel={t('bulkReview')}
      cancelLabel={t('bulkCancel')}
      blocked={!ready || !first || over || plan.lacking.length > 0}
      pending={disabled ? t('bulkChecking') : undefined}
      onOpenChange={onClose}
      onSubmit={state.submit}
      error={problem ?? error}
    >
      {answer.state === 'loading' && <FormSkeleton label={t('bulkChecking')} />}
      {answer.state === 'failed' && (
        <Button onClick={answer.onRetry}>{t('drawerRetry')}</Button>
      )}
      {moved && (
        <>
          {stale.length > 0 && (
            <ActionList
              label={t('bulkFlowChanged')}
              rows={stale.map(({ row, record }) => ({
                id: row.id,
                name: record?.title ?? t('bulkFlowUnavailable'),
                meta: record?.workflow?.statuses.find(
                  (status) => status.id === record.status,
                )?.name,
                to: record ? props.api.linkTo(record.id) : undefined,
              }))}
            />
          )}
          <Button onClick={reload}>{t('bulkFlowRefresh')}</Button>
        </>
      )}
      {ready && (
        <>
          <Choices source={props} state={state} />
          <WorkflowForms source={props} state={state} desk={desk} />
        </>
      )}
    </FormDialogStep>
  )
}
