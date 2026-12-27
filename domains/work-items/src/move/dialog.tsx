import { useLocale } from '@aster/i18n'
import { useMessages } from '@aster/i18n/work-items'
import {
  Button,
  Description,
  ErrorMessage,
  FormDialog,
  FormSkeleton,
  FormValue,
  SearchSelect,
  Select,
  Switch,
  optionHue,
} from '@aster/ui'
import { usePickerLabels } from '../picker-labels'
import type { CommandDialogProps } from '../record/commands'
import { TransferFields } from '../transfer/fields'
import type { MovePreview } from './api'
import { moveSummary, optionChoices } from './preview'
import { useMove } from './use-move'

type State = ReturnType<typeof useMove>
type Props = { context: CommandDialogProps }

function Preview({
  context: { detail },
  state,
  preview,
}: Props & { state: State; preview: MovePreview }) {
  const t = useMessages()
  const locale = useLocale()
  const { choices, form, busy, setMapping, setOption } = state
  const targets = form?.fields ?? []
  const { fields, reasons } = moveSummary(preview)
  const {
    relationCount,
    workTimeEntryCount,
    hasPlan,
    fileCount,
    omittedCommentCount,
  } = preview.staysBehind
  const stays = []
  if (relationCount) stays.push(t('moveRelations', { count: relationCount }))
  if (workTimeEntryCount)
    stays.push(t('moveWorkTime', { count: workTimeEntryCount }))
  if (hasPlan) stays.push(t('movePlan'))
  if (fileCount) stays.push(t('moveFiles', { count: fileCount }))
  if (omittedCommentCount)
    stays.push(t('moveOmitted', { count: omittedCommentCount }))
  function replacement({
    option,
    value,
  }: ReturnType<typeof optionChoices>[number]) {
    const { sourceFieldId, sourceOptionId, targetFieldId } = option
    const source = detail.fields.find(({ id }) => id === sourceFieldId)
    const target = targets.find(({ id }) => id === targetFieldId)
    const label =
      option.label ??
      source?.options?.find(({ id }) => id === sourceOptionId)?.label ??
      t('moveUnknown')
    return (
      <Select
        key={JSON.stringify([sourceFieldId, sourceOptionId])}
        label={t('moveOption', {
          field: target?.name ?? t('changeTypeField'),
          option: label,
        })}
        value={value}
        disabled={busy || state.loading}
        options={[
          { value: '', label: t('changeTypeDrop') },
          ...(target?.options ?? [])
            .filter(({ disabled }) => disabled !== true)
            .map(({ id, label: name, color }) => ({
              value: id,
              label: name,
              hue: optionHue(color),
            })),
        ]}
        onValueChange={(id) => {
          setOption(option, id)
        }}
      />
    )
  }
  function list(words: string[]) {
    return new Intl.ListFormat(locale).format(words)
  }
  const people = preview.droppedMemberIds.flatMap(
    (id) => detail.members.find((member) => member.id === id)?.name ?? [],
  )
  return (
    <>
      <TransferFields
        sources={detail.fields}
        targets={targets}
        fields={fields}
        input={{ fieldMappings: choices.fieldMapping ?? [] }}
        busy={busy}
        setMapping={setMapping}
      />
      {optionChoices(preview, choices.optionMapping ?? []).map(replacement)}
      {preview.missingFieldIds.length > 0 && (
        <FormValue label={t('changeTypeNeed')} emptyText={t('gridBlank')}>
          {list(
            preview.missingFieldIds.map(
              (id) =>
                targets.find((one) => one.id === id)?.name ??
                t('changeTypeField'),
            ),
          )}
        </FormValue>
      )}
      {preview.droppedMemberIds.length > 0 &&
        (people.length ? (
          <FormValue
            label={t('moveMembers', { count: preview.droppedMemberIds.length })}
            emptyText={t('gridBlank')}
          >
            {list(people)}
          </FormValue>
        ) : (
          <Description>
            {t('moveMembers', { count: preview.droppedMemberIds.length })}
          </Description>
        ))}
      {stays.length > 0 && (
        <FormValue label={t('moveStays')} emptyText={t('gridBlank')}>
          {list(stays)}
        </FormValue>
      )}
      {reasons.map((reason) => (
        <ErrorMessage key={reason}>{t(reason)}</ErrorMessage>
      ))}
    </>
  )
}

export function MoveDialog({ context }: Props) {
  const { dialog } = context
  const t = useMessages()
  const { labels } = usePickerLabels()
  const state = useMove(context)
  const { projects, types, choices, busy, preview, retry } = state
  function option({ id, name }: State['types'][number]) {
    return { kind: 'option' as const, id, label: name }
  }
  function projectOption({ id, name, space }: State['projects'][number]) {
    return option({
      id,
      name:
        space === undefined ? name : t('movePlace', { space, project: name }),
    })
  }
  const places = projects.map(projectOption)
  const items = types.map(option)
  return (
    <FormDialog
      open={dialog.open}
      returnFocus={dialog.returnFocus}
      onOpenChange={dialog.onClose}
      onClosed={dialog.onClosed}
      title={t('moveTitle')}
      description={t('moveDetail')}
      submitLabel={t('moveSubmit')}
      cancelLabel={t('stepCancel')}
      pending={busy ? t('gridSaving') : undefined}
      blocked={state.blocked}
      error={state.error}
      onSubmit={() => {
        void state.submit()
      }}
    >
      <SearchSelect
        label={t('moveProject')}
        placeholder={t('moveChoose')}
        labels={labels}
        items={places}
        value={places.find(({ id }) => id === choices.targetProjectId) ?? null}
        allowClear={false}
        disabled={busy || !places.length}
        onValueChange={(next) => {
          if (next) state.selectProject(next.id)
        }}
      />
      {choices.targetProjectId && (
        <>
          <SearchSelect
            label={t('changeTypeTarget')}
            placeholder={t('changeTypeChoose')}
            labels={labels}
            items={items}
            value={items.find(({ id }) => id === state.target?.id) ?? null}
            allowClear={false}
            disabled={busy || !items.length}
            onValueChange={(next) => {
              if (next) state.selectType(next.id)
            }}
          />
          {!state.target && preview?.targetType && (
            <FormValue label={t('changeTypeTarget')} emptyText={t('gridBlank')}>
              {preview.targetType.name}
            </FormValue>
          )}
          <Switch
            label={t('moveComments')}
            checked={choices.includeComments}
            onCheckedChange={state.setComments}
            disabled={busy}
          />
        </>
      )}
      {retry && <Button onClick={retry}>{t('drawerRetry')}</Button>}
      {preview && <Preview context={context} state={state} preview={preview} />}
      {state.loading && <FormSkeleton single label={t('changeTypePreview')} />}
    </FormDialog>
  )
}
