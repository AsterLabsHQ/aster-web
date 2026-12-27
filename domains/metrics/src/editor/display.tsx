import { useMessages } from '@aster/i18n/metrics'
import { Checkbox, Description, Input, Select } from '@aster/ui'
import { kindLabel } from './captions'
import { fits, kinds, openOrder } from './choices'
import type { MetricDraft } from './draft'
import { useMetricLabels } from './labels'

type Props = {
  readonly form: MetricDraft
  readonly onChange: (next: MetricDraft) => void
  readonly error?: string | undefined
  readonly disabled: boolean
}

export function Display({ form, onChange, error, disabled }: Props) {
  const t = useMessages()
  const labels = useMetricLabels()
  const { dimensions, measures } = form
  const available = kinds.filter((kind) =>
    fits(kind, dimensions.length, measures.length),
  )
  function choose(value: string) {
    const kind = available.find((option) => option === value)
    if (kind) onChange({ ...form, kind })
  }
  function limit(top: string) {
    const first = measures[0]
    const sort =
      top !== '' && !form.view.sort.length && first
        ? openOrder({ measureId: first.id, direction: 'desc' })
        : form.view.sort
    onChange({ ...form, top, view: { ...form.view, sort } })
  }
  return (
    <>
      <Select
        label={t('mcKind')}
        value={form.kind}
        options={available.map((value) => ({
          value,
          label: kindLabel(value, labels),
        }))}
        onValueChange={choose}
        disabled={disabled}
      />
      <Description>
        {[
          !available.includes('bar') && t('mcNeedGroup'),
          !available.includes('donut') && t('mcNeedSingle'),
          !available.includes('indicator') && t('mcNeedTotal'),
        ]
          .filter(Boolean)
          .join(' ')}
      </Description>
      {dimensions.length > 0 && (
        <Input
          label={t('mcTop')}
          value={form.top}
          onChange={limit}
          error={error}
          disabled={disabled}
        />
      )}
      <Checkbox
        label={t('mcShow')}
        checked={form.showValues}
        disabled={disabled}
        onCheckedChange={(showValues) => {
          onChange({ ...form, showValues })
        }}
      />
      <Description>{t('mcAfterSave')}</Description>
    </>
  )
}
