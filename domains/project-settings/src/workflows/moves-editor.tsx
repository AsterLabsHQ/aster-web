import { useMessages } from '@aster/i18n/project-settings'
import { FormGroup, SearchSelect, Switch, optionHue } from '@aster/ui'
import { choiceOf, useSelectLabels } from '../choices'
import { withFree, type WorkflowValues } from './form'
import { statusNameAt } from './kinds'
import { leadTo, targetsOf } from './moves'

// From which status an item can go to which. Most workflows leave that open.
export function MovesEditor({
  values,
  error,
  disabled,
  onChange,
}: {
  readonly values: WorkflowValues
  readonly error: string | undefined
  readonly disabled: boolean
  readonly onChange: (values: WorkflowValues) => void
}) {
  const t = useMessages()
  const labels = useSelectLabels()
  const { statuses, moves, free } = values
  const choices = statuses.map((status, index) => ({
    ...choiceOf(status.id, statusNameAt(t, status, index + 1)),
    hue: optionHue(status.color),
  }))
  return (
    <FormGroup label={t('moves')} error={error}>
      <Switch
        label={t('movesFree')}
        description={free ? t('movesFreeDetail') : undefined}
        checked={free}
        disabled={disabled}
        onCheckedChange={(next) => {
          onChange(withFree(values, next))
        }}
      />
      {!free &&
        choices.map((start) => (
          <SearchSelect
            key={start.id}
            multiple
            allowClear
            label={t('movesFrom', { name: start.label })}
            placeholder={t('movesNone')}
            items={choices.filter((choice) => choice.id !== start.id)}
            value={choices.filter((choice) =>
              targetsOf(moves, start.id).includes(choice.id),
            )}
            disabled={disabled}
            labels={labels}
            onValueChange={(next) => {
              onChange({
                ...values,
                moves: leadTo(
                  moves,
                  start.id,
                  next.map((choice) => choice.id),
                ),
              })
            }}
          />
        ))}
    </FormGroup>
  )
}
