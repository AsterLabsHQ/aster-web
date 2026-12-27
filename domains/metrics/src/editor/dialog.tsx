import { useMessages } from '@aster/i18n/metrics'
import { FormDialog, FormGroup, Input, type ReturnFocus } from '@aster/ui'
import { ViewToolbar, type ViewToolbarProps } from '@aster/view-query'
import { useState, type ReactNode } from 'react'
import type { ChartInput, MetricChart, MetricDimension } from '../data/api'
import { supportedFields, toolbarFields } from './choices'
import { Display } from './display'
import {
  changeGroups,
  chartInput,
  chartIssues,
  newChart,
  openChart,
} from './draft'
import { Grouping } from './grouping'
import { useMetricLabels } from './labels'
import { Measures } from './measures'
import { projectFields, type MetricNames } from './names'
import { ReadOnly } from './read-only'

export type MetricFilterTools = Pick<ViewToolbarProps, 'labels' | 'dates'>

type Props = {
  readonly chart?: MetricChart | undefined
  readonly names: MetricNames
  readonly filter: MetricFilterTools
  readonly busy: boolean
  readonly blocked?: boolean | undefined
  readonly notice?: ReactNode
  readonly onSave: (input: ChartInput) => void
  readonly onClose: () => void
  readonly returnFocus?: ReturnFocus
  readonly open?: boolean | undefined
  readonly onClosed?: (() => void) | undefined
}

export function ChartEditor({
  chart,
  names,
  filter,
  busy,
  blocked,
  notice,
  onSave,
  onClose,
  returnFocus,
  open = true,
  onClosed,
}: Props) {
  const t = useMessages()
  const labels = useMetricLabels()
  const [form, setForm] = useState(() =>
    chart ? openChart(chart, names) : newChart(),
  )
  const [tried, setTried] = useState(false)
  const [focus, setFocus] = useState<object>()
  if (!form) {
    return (
      chart && (
        <FormDialog
          open={open}
          returnFocus={returnFocus}
          onOpenChange={onClose}
          onClosed={onClosed}
          title={t('mcRead')}
          description={t('mcReadOnly')}
          submitLabel={t('close')}
          onSubmit={onClose}
        >
          <ReadOnly chart={chart} names={names} labels={filter.labels} />
        </FormDialog>
      )
    )
  }
  const draft = form
  const fields = supportedFields(projectFields(names))
  const { measures, dimensions, view } = draft
  const issues = chartIssues(draft, names)
  const nameError =
    !tried || issues.name === undefined
      ? undefined
      : issues.name === 'required'
        ? t('placeNameRequired')
        : t('textMost', { most: 120 })
  const filterError =
    issues.filter === 'unsupported'
      ? t('mcBadFilter')
      : issues.filter === 'limit'
        ? t('mcFilterLimit')
        : issues.sort
          ? t('mcSortLimit')
          : issues.search
            ? t('textMost', { most: 200 })
            : undefined
  function group(dimensions: MetricDimension[]) {
    setForm(changeGroups(draft, dimensions, measures))
  }
  function submit() {
    setTried(true)
    if (issues.name !== undefined) setFocus({})
    const input = chartInput(draft, names, chart)
    if (input) onSave(input)
  }
  return (
    <FormDialog
      open={open}
      returnFocus={returnFocus}
      onOpenChange={onClose}
      onClosed={onClosed}
      title={chart ? t('mcEdit') : t('mcNew')}
      description={t('mcScope', { project: names.projectName })}
      submitLabel={t('mcSave')}
      cancelLabel={t('stepCancel')}
      pending={busy ? t('memberSaving') : undefined}
      blocked={blocked}
      error={
        issues.changed || (tried && Object.values(issues).some(Boolean))
          ? t('recordInvalid')
          : undefined
      }
      onSubmit={submit}
    >
      <Input
        label={t('mcName')}
        value={draft.name}
        onChange={(name) => {
          setForm({ ...draft, name })
        }}
        focusRequest={focus}
        error={nameError}
      />
      <Measures
        names={names}
        labels={filter.labels}
        measures={measures}
        fields={fields}
        disabled={busy}
        onChange={(next) => {
          setForm(changeGroups(draft, dimensions, next))
        }}
      />
      <Grouping
        index={0}
        names={names}
        labels={filter.labels}
        fields={fields}
        dimensions={dimensions}
        onChange={group}
        disabled={busy}
      />
      {dimensions.length > 0 && (
        <Grouping
          index={1}
          names={names}
          labels={filter.labels}
          fields={fields}
          dimensions={dimensions}
          onChange={group}
          disabled={busy}
          error={issues.repeated ? t('mcDistinct') : undefined}
        />
      )}
      <FormGroup label={t('mcFilter')} error={filterError}>
        <ViewToolbar
          label={t('mcFilter')}
          fields={toolbarFields(fields, measures, dimensions, names, labels)}
          labels={filter.labels}
          dates={filter.dates}
          query={view}
          onQueryChange={(next) => {
            if (!busy) setForm({ ...draft, view: next })
          }}
          maxConditions={63}
        />
      </FormGroup>
      <Display
        form={draft}
        onChange={setForm}
        error={issues.top ? t('mcTopRange') : undefined}
        disabled={busy}
      />
      {notice}
    </FormDialog>
  )
}
