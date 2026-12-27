import { useMessages } from '@aster/i18n/field-settings'
import { formatNumber, type NumberFormat } from '@aster/platform'
import { Checkbox, Description, FormGroup, Input, Select } from '@aster/ui'
import { same } from '../changes'
import {
  changedPlaces,
  decimalPlaces,
  example,
  invalidUnit,
  savedFormat,
  unitLimit,
} from './number-format'

export function FormatEditor({
  opened,
  current,
  value,
  disabled,
  tried,
  onChange,
}: {
  readonly opened: NumberFormat | undefined
  readonly current: NumberFormat | undefined
  readonly value: NumberFormat | undefined
  readonly disabled: boolean
  readonly tried: boolean
  readonly onChange: (value: NumberFormat) => void
}) {
  const t = useMessages()
  const format = value ?? {}
  const preview = savedFormat(opened, value, current)
  return (
    <FormGroup label={t('numberFormat')}>
      {!same(opened, current) && (
        <Description>
          {t('numberCurrent', { value: formatNumber(example, current) })}
        </Description>
      )}
      <div className="flex min-w-0 gap-2">
        <div className="w-full min-w-0">
          <Select
            label={t('numberDecimals')}
            options={[
              { value: '', label: t('numberEntered') },
              ...decimalPlaces.map((places) => ({
                value: String(places),
                label: String(places),
              })),
            ]}
            value={String(format.decimals ?? '')}
            disabled={disabled}
            onValueChange={(choice) => {
              onChange(changedPlaces(format, choice))
            }}
          />
        </div>
        <div className="w-full min-w-0">
          <Input
            label={t('numberUnit')}
            value={format.unit ?? ''}
            error={
              tried && invalidUnit(format)
                ? t('numberUnitError', { most: unitLimit })
                : undefined
            }
            onChange={(unit) => {
              onChange({ ...format, unit })
            }}
          />
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <Checkbox
          label={t('numberGrouping')}
          checked={format.grouping === true}
          disabled={disabled}
          onCheckedChange={(grouping) => {
            onChange({ ...format, grouping })
          }}
        />
        <Checkbox
          label={t('numberPercent')}
          checked={format.style === 'percent'}
          disabled={disabled}
          onCheckedChange={(percent) => {
            const { style: _style, ...rest } = format
            onChange(percent ? { ...rest, style: 'percent' } : rest)
          }}
        />
      </div>
      <Description>
        {t('numberPreview', {
          value: formatNumber(example, preview.numberFormat),
        })}
      </Description>
    </FormGroup>
  )
}
