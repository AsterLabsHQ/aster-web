import { currentDay, useLocale } from '@aster/i18n'
import { useMessages } from '@aster/i18n/work-items'
import {
  Button,
  Description,
  ErrorMessage,
  FormDialog,
  FormGroup,
  FormSkeleton,
  FormValue,
  SearchSelect,
  Select,
  entryIconName,
  isWeekend,
} from '@aster/ui'
import { useState } from 'react'
import { FilesScope } from '../files/scope'
import { FormField } from '../form-fields'
import { endsOf } from '../links/ends'
import { usePickerLabels } from '../picker-labels'
import type { CommandDialogProps } from '../record/commands'
import { peopleOf, toMention } from '../record/members'
import type { TypePreview } from './api'
import { previewOf, targetsFor } from './preview'
import { useChangeType } from './use-change-type'

type State = ReturnType<typeof useChangeType>
type Props = { context: CommandDialogProps }
function Choice({
  label,
  options,
  value,
  disabled,
  change,
}: {
  label: string
  options: TypePreview['availableWorkflows']
  value: string
  disabled: boolean
  change: (id: string) => void
}) {
  const t = useMessages()
  if (!options.length) return null
  return options.length === 1 ? (
    <FormValue label={label} emptyText={t('gridBlank')}>
      {options[0]?.name}
    </FormValue>
  ) : (
    <Select
      label={label}
      options={options.map(({ id, name }) => ({ value: id, label: name }))}
      value={value}
      disabled={disabled}
      onValueChange={change}
    />
  )
}

function Preview({
  context: { detail, project },
  state,
  preview,
}: Props & { state: State; preview: TypePreview }) {
  const t = useMessages()
  const locale = useLocale()
  const { kept, lost, links, reasons } = previewOf(preview)
  const { form, input, choices, busy, setMapping } = state
  const ends = endsOf(project.relations, detail.record.typeId)
  function list(words: string[]) {
    return new Intl.ListFormat(locale).format(words)
  }
  function source(id: string) {
    return detail.fields.find((field) => field.id === id)
  }
  function sourceName(id: string) {
    return source(id)?.name ?? t('changeTypeField')
  }
  const targets = form?.fields ?? []
  function relationCount([id, count]: [string, number]) {
    const related = ends
      .filter((end) => end.relationId === id)
      .map((end) => end.name)
    return t('changeTypeCount', {
      relation: related.length ? list(related) : t('changeTypeRelation'),
      count,
    })
  }
  function mappingFor({
    sourceFieldId,
    targetFieldId,
  }: TypePreview['fields'][number]) {
    const field = source(sourceFieldId)
    const mapping = choices.fieldMappings?.find(
      (one) => one.sourceFieldId === sourceFieldId,
    )
    if (!field || (targetFieldId !== null && !mapping)) return null
    const options = targetsFor(field, targets, preview, input ?? choices)
    if (!options.length && !mapping) return null
    return (
      <Select
        key={sourceFieldId}
        label={t('changeTypeKeep', { field: field.name })}
        value={mapping?.targetFieldId ?? ''}
        disabled={busy}
        options={[
          { value: '', label: t('changeTypeDrop') },
          ...options.map(({ id, name }) => ({ value: id, label: name })),
        ]}
        onValueChange={(id) => setMapping(sourceFieldId, id)}
      />
    )
  }
  return (
    <>
      <Choice
        label={t('flowWorkflow')}
        options={preview.availableWorkflows}
        value={state.selected.targetWorkflowId ?? preview.targetWorkflowId}
        disabled={busy}
        change={state.setWorkflow}
      />
      <Choice
        label={t('gridStatus')}
        options={preview.availableStatuses}
        value={state.selected.targetStatusId ?? preview.targetStatusId}
        disabled={busy || state.loading}
        change={state.setStatus}
      />
      {preview.availableStatuses.length > 1 && (
        <Description>{t('changeTypeNode')}</Description>
      )}
      {kept.length > 0 && (
        <FormValue label={t('changeTypeKept')} emptyText={t('gridBlank')}>
          {list(kept.map(({ sourceFieldId }) => sourceName(sourceFieldId)))}
        </FormValue>
      )}
      {lost.length > 0 && (
        <FormValue label={t('changeTypeLost')} emptyText={t('gridBlank')}>
          {list(lost.map(({ sourceFieldId }) => sourceName(sourceFieldId)))}
        </FormValue>
      )}
      {preview.fields.map(mappingFor)}
      {links.size > 0 && (
        <FormValue label={t('changeTypeLinks')} emptyText={t('gridBlank')}>
          {list([...links].map(relationCount))}
        </FormValue>
      )}
      {preview.action === 'blocked' &&
        reasons.map((reason) => (
          <ErrorMessage key={reason}>{t(reason)}</ErrorMessage>
        ))}
    </>
  )
}

export function ChangeTypeDialog({ context }: Props) {
  const t = useMessages()
  const locale = useLocale()
  const { labels } = usePickerLabels()
  const [today] = useState(currentDay)
  const {
    detail,
    dialog,
    project,
    item: { api, place },
  } = context
  const state = useChangeType(context)
  const { entry, preview, type, types, busy, loading, error, retry } = state
  function option({ id, name, icon }: State['types'][number]) {
    return {
      kind: 'option' as const,
      id,
      label: name,
      icon: entryIconName(icon),
    }
  }
  const items = types.map(option)
  const people = peopleOf(detail.members, project.me)
  const mentions = detail.members.map(toMention)
  const page = { today, locale, calendar: { isNonWorking: isWeekend } }
  return (
    <FilesScope
      scope={{ api: api.files, desk: state.desk, projectId: place.projectId }}
    >
      <FormDialog
        open={dialog.open}
        onOpenChange={dialog.onClose}
        onClosed={dialog.onClosed}
        returnFocus={dialog.returnFocus}
        title={t('changeTypeTitle')}
        description={t('changeTypeDetail')}
        submitLabel={t('changeTypeTitle')}
        cancelLabel={t('stepCancel')}
        pending={busy ? t('gridSaving') : undefined}
        error={error}
        blocked={state.blocked}
        onSubmit={() => {
          void state.submit()
        }}
      >
        <SearchSelect
          label={t('changeTypeTarget')}
          placeholder={t('changeTypeChoose')}
          labels={labels}
          items={items}
          value={items.find(({ id }) => id === type?.id) ?? null}
          allowClear={false}
          disabled={busy || !items.length}
          onValueChange={(next) => {
            if (next) state.selectType(next.id)
          }}
        />
        {retry && <Button onClick={retry}>{t('drawerRetry')}</Button>}
        {preview && (
          <Preview context={context} state={state} preview={preview} />
        )}
        {entry.fields.length > 0 && (
          <FormGroup label={t('changeTypeNeed')}>
            {entry.fields.map((field) => (
              <FormField
                key={field.id}
                field={field}
                page={page}
                people={people}
                mentions={mentions}
                value={entry.values.get(field.id)}
                error={state.problem(field) ?? entry.errorOf(field)}
                focusRequest={entry.focusOf(field)}
                onChange={(value) => {
                  state.change(field.id, value)
                }}
              />
            ))}
          </FormGroup>
        )}
        {state.unavailable.length > 0 && (
          <ErrorMessage>
            {t('createMissing', {
              fields: new Intl.ListFormat(locale).format(
                state.unavailable.map(
                  (id) =>
                    state.form?.fields.find((field) => field.id === id)?.name ??
                    t('changeTypeField'),
                ),
              ),
            })}
          </ErrorMessage>
        )}
        {loading && <FormSkeleton single label={t('changeTypePreview')} />}
      </FormDialog>
    </FilesScope>
  )
}
