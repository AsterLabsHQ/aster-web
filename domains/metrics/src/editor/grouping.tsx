import { useMessages } from '@aster/i18n/metrics'
import { SearchSelect, Select, type Choice } from '@aster/ui'
import type { PanelLabels } from '@aster/view-query'
import type { MetricDimension } from '../data/api'
import { periodLabel } from './captions'
import {
  dimensionId,
  dimensionsFor,
  fieldChoice,
  periodOf,
  periods,
} from './choices'
import { useMetricLabels } from './labels'
import { dimensionName, type MetricNames, type MetricField } from './names'

type GroupingProps = {
  readonly names: MetricNames
  readonly fields: readonly MetricField[]
  readonly labels: PanelLabels
  readonly dimensions: MetricDimension[]
  readonly index: 0 | 1
  readonly error?: string | undefined
  readonly disabled: boolean
  readonly onChange: (dimensions: MetricDimension[]) => void
}

export function Grouping({
  names,
  fields,
  labels,
  dimensions,
  index,
  error,
  disabled,
  onChange,
}: GroupingProps) {
  const t = useMessages()
  const words = useMetricLabels()
  const groups = dimensionsFor(fields)
  const group = dimensions.at(index)
  const selected = group && dimensionId(group)
  const choices = groups.map((item) =>
    fieldChoice(dimensionId(item), dimensionName(item, names, words)),
  )
  const choice = groups.find((item) => dimensionId(item) === selected)
  const dates = choice && 'granularity' in choice
  function replace(next: MetricDimension) {
    onChange([
      ...dimensions.slice(0, index),
      next,
      ...dimensions.slice(index + 1),
    ])
  }
  function select(next: Choice | null) {
    if (next?.id === selected) return
    if (!next) {
      onChange(dimensions.slice(0, index))
      return
    }
    const item = groups.find((one) => dimensionId(one) === next.id)
    if (item) replace(item)
  }
  function period(next: string) {
    const granularity = periods.find((one) => one === next)
    if (granularity && group && group.kind !== 'project')
      replace({ ...group, granularity })
  }
  return (
    <>
      <SearchSelect
        label={index === 0 ? t('mcGroup') : t('mcThenGroup')}
        placeholder={words.none}
        allowClear
        labels={labels.fieldPicker}
        items={choices}
        value={choices.find((item) => item.id === selected) ?? null}
        onValueChange={select}
        disabled={disabled}
        error={error}
      />
      {dates === true && group && group.kind !== 'project' && (
        <Select
          label={t('mcPeriod')}
          value={periodOf(group)}
          options={periods.map((value) => ({
            value,
            label: periodLabel(value, words),
          }))}
          onValueChange={period}
          disabled={disabled}
        />
      )}
    </>
  )
}
