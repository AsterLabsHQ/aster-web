import { useMessages } from '@aster/i18n/field-settings'
import { Description, Textarea } from '@aster/ui'
import type { NodeValues } from './node-values'

export function TipEditor({
  values,
  current,
  disabled,
  invalid,
  onChange,
}: {
  readonly values: NodeValues
  readonly current: string
  readonly disabled: boolean
  readonly invalid: boolean
  readonly onChange: (tip: string) => void
}) {
  const t = useMessages()
  return (
    <>
      <Textarea
        label={t('flowTip')}
        value={values.tip}
        onValueChange={onChange}
        disabled={disabled}
        error={invalid ? t('flowTipLimit') : undefined}
      />
      <Description>{t('flowTipHelp')}</Description>
      {current !== values.originalTip && (
        <Description>
          {current === ''
            ? t('flowTipRemoved')
            : t('flowTipCurrent', { tip: current })}
        </Description>
      )}
    </>
  )
}
