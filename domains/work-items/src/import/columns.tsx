import { useMessages } from '@aster/i18n/record-files'
import { useCreationFields } from './use-columns'
import {
  Box,
  Button,
  ErrorMessage,
  FormSkeleton,
  SearchSelect,
  TextTable,
} from '@aster/ui'
import { useState } from 'react'
import { fieldPrefix } from '../record/definition'
import { usePickerLabels } from '../picker-labels'
import type { ListCommandContext } from '../records/command-context'
import { useListLabels } from '../records/use-list-labels'
import type { ImportSession } from './api'
import { availableTargets, targetOf, option, fieldChoices } from './model'
import { problem, reason } from './text'
import type { State } from './use-import'

type Props = {
  state: State
  session: ImportSession
  context: ListCommandContext
}
type Field = { id: string; name: string }

export function Columns(props: Props) {
  if (props.session.mode === 'create')
    return (
      <CreateColumns
        state={props.state}
        session={props.session}
        context={props.context}
      />
    )
  const fields = props.context.fields.flatMap((field) =>
    field.readOnly !== true && field.id.startsWith(fieldPrefix)
      ? [{ id: field.id.slice(fieldPrefix.length), name: field.name }]
      : [],
  )
  return <Table state={props.state} session={props.session} fields={fields} />
}

function CreateColumns(props: Props) {
  const { projectId, typeId } = props.session
  const t = useMessages()
  const answer = useCreationFields(props.context.api, projectId, typeId)
  if (answer.state === 'loading')
    return <FormSkeleton label={t('importPending')} />
  if (answer.state === 'failed')
    return (
      <>
        <ErrorMessage>{t('importConnection')}</ErrorMessage>
        <Button onClick={answer.onRetry}>{t('drawerRetry')}</Button>
      </>
    )
  return (
    <Table state={props.state} session={props.session} fields={answer.value} />
  )
}

function Table({
  state,
  session,
  fields,
}: Pick<Props, 'state' | 'session'> & { fields: readonly Field[] }) {
  const t = useMessages()
  const names = useListLabels()
  const { labels } = usePickerLabels()
  const [focus] = useState({})
  const all = fieldChoices(session.columns, fields, {
    ...names,
    id: t('importId'),
    code: t('importCode'),
    parent: t('exportParent'),
  })
  const customCode = fields.some((field) => field.id === '__code')
  function row(column: ImportSession['columns'][number], i: number) {
    const { index, rawHeader, labelHeader } = column
    const target = targetOf(column)
    const items = [
      { id: '', name: t('importIgnore') },
      ...availableTargets(
        session.columns,
        index,
        session.mode,
        all,
        customCode,
      ),
    ].map(option)
    const selected = items.find((item) => item.id === target)
    const message =
      state.row === index &&
      state.error !== undefined &&
      state.error !== 'stale_revision'
        ? reason(state.error)
        : problem(column)
    return [
      <Box key={rawHeader}>
        {rawHeader}
        {labelHeader !== undefined &&
          labelHeader !== '' &&
          labelHeader !== rawHeader && <Box>{labelHeader}</Box>}
      </Box>,
      <SearchSelect
        key={index}
        labelHidden
        label={t('importTarget', { name: rawHeader })}
        placeholder={t('importSelect')}
        labels={labels}
        focusRequest={i === 0 ? focus : undefined}
        items={items}
        allowClear={false}
        value={
          selected ??
          (target !== undefined && target !== ''
            ? option({ id: target, name: column.targetName ?? target })
            : null)
        }
        disabled={state.pending}
        error={message ? t(message) : undefined}
        onValueChange={(item) => {
          if (item && item.id !== target) state.change(index, item.id)
        }}
      />,
    ]
  }
  return (
    <TextTable
      label={t('importColumns')}
      align={[]}
      rows={[
        [t('importColumn'), t('importField')],
        ...session.columns.map(row),
      ]}
    />
  )
}
