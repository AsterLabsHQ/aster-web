import { useMessages } from '@aster/i18n/metrics'
import { Button, FormGroup, IconButton, SearchSelect, Select } from '@aster/ui'
import type { PanelLabels } from '@aster/view-query'
import { operationLabel } from './captions'
import { fieldChoice, numericFields, operations, type Measure } from './choices'
import { useMetricLabels } from './labels'
import { measureName, type MetricNames, type MetricField } from './names'

type Props = {
  readonly names: MetricNames
  readonly fields: readonly MetricField[]
  readonly labels: PanelLabels
  readonly measures: Measure[]
  readonly disabled: boolean
  readonly onChange: (measures: Measure[]) => void
}

function availableId(measures: Measure[]) {
  let index = 1
  const ids = new Set(measures.map((item) => item.id))
  while (ids.has('m' + String(index))) index += 1
  return 'm' + String(index)
}

export function Measures({
  names,
  fields,
  labels,
  measures,
  disabled,
  onChange,
}: Props) {
  const t = useMessages()
  const words = useMetricLabels()
  const numbers = numericFields(fields)
  const items = numbers.map(({ id, name }) => fieldChoice(id, name))
  const options = operations.map((value) => ({
    value,
    label: operationLabel(value, words),
    disabled: value !== 'count' && !items.length,
  }))
  function add() {
    onChange([...measures, { id: availableId(measures), operation: 'count' }])
  }
  function replace(next: Measure) {
    onChange(measures.map((item) => (item.id === next.id ? next : item)))
  }
  function select(measure: Measure, choice: string) {
    const operation = operations.find((value) => value === choice)
    if (!operation) return
    const { id } = measure
    if (operation === 'count') replace({ id, operation })
    else {
      const columnId = 'columnId' in measure ? measure.columnId : numbers[0]?.id
      if (columnId !== undefined) replace({ id, operation, columnId })
    }
  }
  return (
    <>
      {measures.map((measure) => (
        <FormGroup
          key={measure.id}
          label={t('mcMeasure')}
          action={
            measures.length > 1 && (
              <IconButton
                icon="X"
                label={t('mcRemove', {
                  name: measureName(measure, names, words),
                })}
                disabled={disabled}
                onClick={() => {
                  onChange(measures.filter((item) => item.id !== measure.id))
                }}
              />
            )
          }
        >
          <Select
            label={t('mcMeasure')}
            labelHidden
            value={measure.operation}
            options={options}
            disabled={disabled}
            onValueChange={(next) => {
              select(measure, next)
            }}
          />
          {'columnId' in measure && (
            <SearchSelect
              label={t('mcNumber')}
              placeholder={labels.chooseField}
              labels={labels.fieldPicker}
              items={items}
              disabled={disabled}
              value={items.find((item) => item.id === measure.columnId) ?? null}
              onValueChange={(next) => {
                if (next) replace({ ...measure, columnId: next.id })
              }}
            />
          )}
        </FormGroup>
      ))}
      {measures.length < 8 && (
        <Button
          variant="ghost"
          size="sm"
          icon="Plus"
          disabled={disabled}
          onClick={add}
        >
          {t('mcAddMeasure')}
        </Button>
      )}
    </>
  )
}
