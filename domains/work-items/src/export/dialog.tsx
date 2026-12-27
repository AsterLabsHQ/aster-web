import { useLocale } from '@aster/i18n'
import { useMessages } from '@aster/i18n/record-files'
import {
  Box,
  Button,
  Checkbox,
  Description,
  ErrorMessage,
  FormDialog,
  FormGroup,
  IconButton,
  Inline,
  ReorderList,
  SearchSelect,
  Select,
} from '@aster/ui'
import { useState } from 'react'
import { useFileWords } from '../files/words'
import { usePickerLabels } from '../picker-labels'
import type { ListCommandContext } from '../records/command-context'
import { useListLabels } from '../records/use-list-labels'
import { useReorderLabels } from '../reorder-labels'
import { running, type ExportJob } from './api'
import { exportInput, maxColumns, invalidSelection } from './input'
import { exportColumns } from './list'
import { exportMessage, exportState, formats } from './text'
import { useExport, useProgress, useCancel } from './use-export'

type State = ReturnType<typeof useExport>

function Progress({
  context,
  job,
  state,
}: {
  context: ListCommandContext
  job: ExportJob
  state: State
}) {
  const t = useMessages()
  const latest = useProgress(context.api.exports, context.projectId, job.id)
  if (typeof latest === 'string')
    return <ErrorMessage>{t(exportMessage(latest))}</ErrorMessage>
  return <Job job={running(job) && latest ? latest : job} state={state} />
}

function Job({ job, state }: { job: ExportJob; state: State }) {
  const t = useMessages()
  const locale = useLocale()
  const { size } = useFileWords()
  const { id, exportedRows, totalRows, sizeBytes, expiresAt, status } = job
  const cancel = useCancel(state, id)
  const counted = status === 'running' || status === 'ready'
  const date = new Intl.DateTimeFormat(locale, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(expiresAt))
  return (
    <FormGroup label={t(job.format === 'csv' ? 'exportCsv' : 'exportExcel')}>
      <Inline className="items-center gap-2">
        <Box>{t(exportState(status))}</Box>
        {counted && (
          <Box>
            {totalRows === undefined
              ? t('exportRows', { count: exportedRows })
              : t('exportProgress', {
                  count: totalRows,
                  written: exportedRows,
                })}
          </Box>
        )}
        {sizeBytes !== undefined && <Box>{size(sizeBytes)}</Box>}
        {running(job) && (
          <Button
            size="sm"
            disabled={state.pending !== undefined}
            onClick={cancel}
          >
            {t('exportCancel')}
          </Button>
        )}
        {status === 'ready' && (
          <Button
            size="sm"
            disabled={state.pending !== undefined}
            onClick={() => {
              state.download(id)
            }}
          >
            {t('exportDownload')}
          </Button>
        )}
      </Inline>
      {status === 'ready' && (
        <Description>{t('exportExpires', { date })}</Description>
      )}
      {status === 'failed' && (
        <ErrorMessage>{t(exportMessage(job.errorCode))}</ErrorMessage>
      )}
    </FormGroup>
  )
}

function Columns({
  options,
  ids,
  change,
  error,
  disabled,
}: {
  options: ReturnType<typeof exportColumns>['columns']
  ids: readonly string[]
  change: (next: string[]) => void
  error: string | undefined
  disabled: boolean
}) {
  const t = useMessages()
  const reorder = useReorderLabels()
  const { labels } = usePickerLabels()
  const [focus, setFocus] = useState<object>()
  const items = ids.flatMap(
    (id) => options.find((column) => column.id === id) ?? [],
  )
  function option({
    id,
    name,
  }: ReturnType<typeof exportColumns>['columns'][number]) {
    return { id, label: name, kind: 'option' as const }
  }
  const choices = options.filter(({ id }) => !ids.includes(id)).map(option)
  return (
    <FormGroup label={t('exportColumns')} error={error}>
      <ReorderList
        items={items.map((item) => ({ ...item, disabled }))}
        labels={reorder}
        onReorder={(next) => {
          change(next.map((item) => item.id))
        }}
        renderRow={({ id, name }) => (
          <>
            <Box className="w-full min-w-0">{name}</Box>
            <IconButton
              icon="X"
              disabled={disabled || ids.length === 1}
              label={t('exportRemove', { name })}
              onClick={() => {
                change(ids.filter((key) => key !== id))
                setFocus({})
              }}
            />
          </>
        )}
      />
      <SearchSelect
        labelHidden
        label={t('exportAdd')}
        placeholder={t('exportAdd')}
        labels={labels}
        focusRequest={focus}
        disabled={disabled || !choices.length || ids.length >= maxColumns}
        items={choices}
        value={null}
        onValueChange={(item) => {
          if (item) change([...ids, item.id])
        }}
      />
    </FormGroup>
  )
}

function useScope({ selected, recordIds, total }: ListCommandContext) {
  const t = useMessages()
  const count = recordIds?.length ?? total
  if (selected)
    return count === undefined
      ? t('exportSelected')
      : t('exportSelectedCount', { count })
  return count === undefined ? t('exportAll') : t('exportAllCount', { count })
}

export function ExportDialog({
  context,
}: {
  readonly context: ListCommandContext
}) {
  const t = useMessages()
  const labels = useListLabels()
  const scope = useScope(context)
  if (invalidSelection(context.recordIds))
    return (
      <FormDialog
        open={context.open}
        onOpenChange={context.onClose}
        onClosed={context.onClosed}
        title={labels.exportTitle}
        description={scope}
        returnFocus={context.returnFocus}
        submitLabel={t('close')}
        onSubmit={context.onClose}
      >
        <ErrorMessage>{t('exportSelectionLimit')}</ErrorMessage>
      </FormDialog>
    )
  return <ExportForm context={context} scope={scope} />
}

function ExportForm({
  context,
  scope,
}: {
  readonly context: ListCommandContext
  scope: string
}) {
  const t = useMessages()
  const labels = useListLabels()
  const { columns: options, visible } = exportColumns(context.fields, {
    ...labels,
    id: t('exportId'),
    type: t('exportType'),
    parent: t('exportParent'),
  })
  const state = useExport(context.projectId, context.api.exports)
  const { sending, current, jobs, loading, error, retry } = state
  const [format, setFormat] = useState<ExportJob['format']>('xlsx')
  const [columns, setColumns] = useState(visible)
  const [importable, setImportable] = useState(false)
  const input = exportInput(context, columns, format, importable)
  const recent = jobs.filter((job) => job.id !== current?.id)
  return (
    <FormDialog
      open={context.open}
      onOpenChange={context.onClose}
      onClosed={context.onClosed}
      title={labels.exportTitle}
      description={scope}
      returnFocus={context.returnFocus}
      submitLabel={current ? t('close') : labels.exportTitle}
      cancelLabel={current ? undefined : t('close')}
      blocked={sending || (!current && typeof input === 'string')}
      error={error === undefined ? undefined : t(exportMessage(error))}
      onSubmit={() => {
        if (current) context.onClose()
        else if (typeof input !== 'string') state.submit(input)
      }}
    >
      {current ? (
        <>
          <Progress context={context} state={state} job={current} />
          <Description>{t('exportGoesOn')}</Description>
        </>
      ) : (
        <>
          <Select
            label={t('exportFormat')}
            options={formats.map(({ value, label }) => ({
              value,
              label: t(label),
            }))}
            disabled={sending}
            value={format}
            onValueChange={(value) => {
              if (value === 'csv' || value === 'xlsx') setFormat(value)
            }}
          />
          <Columns
            ids={columns}
            options={options}
            disabled={sending}
            change={setColumns}
            error={input === 'exportColumnLimit' ? t(input) : undefined}
          />
          <Checkbox
            label={t('exportImportable')}
            checked={importable}
            disabled={sending}
            onCheckedChange={setImportable}
          />
          <Description>{t('exportImportHint')}</Description>
        </>
      )}
      {(!current || recent.length > 0 || state.historyError) && (
        <FormGroup label={t('exportRecent')}>
          {loading && !jobs.length && (
            <Description>{t('exportLoading')}</Description>
          )}
          {!loading && !state.historyError && !jobs.length && !current && (
            <Description>{t('exportEmpty')}</Description>
          )}
          {recent.map((job) => (
            <Job key={job.id} job={job} state={state} />
          ))}
          {state.historyError && (
            <Button onClick={retry}>{t('drawerRetry')}</Button>
          )}
        </FormGroup>
      )}
    </FormDialog>
  )
}
