import { useMessages } from '@aster/i18n/automation'
import { FormGroup, RadioGroup, SearchSelect, Select } from '@aster/ui'
import { choiceOf, useSelectLabels } from '../choices'
import { Later } from '../later'
import { OrderedEditor } from '../ordered-editor'
import { Conditions } from './conditions'
import type { Form, Row } from './model'
import type { Context } from './port'
import {
  stepEntries,
  stepEntry,
  stepLabel,
  triggerEntries,
  triggerEntry,
} from './registry'

type Props = {
  readonly context: Context
  readonly form: Form
  readonly onChange: (form: Form) => void
  readonly newId: () => string
  readonly disabled: boolean
  readonly showErrors: boolean
}

function matchOptions(t: ReturnType<typeof useMessages>) {
  return [
    { value: 'all', label: t('autoAll') },
    { value: 'any', label: t('autoAny') },
  ] as const
}

function Steps({
  form,
  context,
  onChange,
  newId,
  disabled,
  showErrors,
}: Props) {
  const t = useMessages()
  const { rows } = form
  const choices = stepEntries.filter(
    (entry) =>
      !entry.maxOne || !rows.some((row) => row.value.kind === entry.id),
  )
  return (
    <OrderedEditor<Row>
      tall
      label={t('autoThen')}
      items={rows}
      disabled={disabled}
      picker={{
        label: t('autoAddStep'),
        choices:
          rows.length >= 10
            ? []
            : choices.map(({ id, label, icon }) =>
                choiceOf(id, t(label), icon),
              ),
        newItem: (kind) => {
          const entry = choices.find(({ id }) => id === kind)
          if (!entry) throw new Error('AUTOMATION_STEP')
          return { id: newId(), value: entry.start(context) }
        },
      }}
      nameOf={({ value }, position) =>
        t('autoStep', { position, action: stepLabel(t, value.kind) })
      }
      onChange={(next) => onChange({ ...form, rows: next })}
      renderItem={({ item: { id, value }, focusRequest, onChange: change }) => {
        const entry = stepEntry(value.kind)
        if (!entry) return null
        const problem = showErrors ? entry.problem(value, context) : undefined
        return (
          <>
            <Select
              label={t('autoAction')}
              options={stepEntries.map((one) => ({
                value: one.id,
                label: t(one.label),
                disabled: one.id !== value.kind && !choices.includes(one),
              }))}
              value={value.kind}
              disabled={disabled}
              focusRequest={focusRequest}
              error={problem && t(problem)}
              onValueChange={(kind) => {
                const next = choices.find((one) => one.id === kind)
                if (next && next !== entry)
                  change({ id, value: next.start(context) })
              }}
            />
            <Later key={entry.id} deferred={entry.form}>
              {(Part) => (
                <Part
                  value={value}
                  onChange={(next) => change({ id, value: next })}
                  context={context}
                  disabled={disabled}
                  showErrors={showErrors}
                />
              )}
            </Later>
          </>
        )
      }}
    />
  )
}

export function Parts(props: Props) {
  const { form, context, onChange, disabled, showErrors } = props
  const t = useMessages()
  const labels = useSelectLabels()
  const { trigger, conditionMatch, conditions } = form
  const entry = triggerEntry(trigger.eventType)
  const problem = showErrors && entry?.problem(trigger, context)
  const events = triggerEntries.map(({ id, label, icon }) =>
    choiceOf(id, t(label), icon),
  )
  return (
    <>
      <FormGroup label={t('autoWhen')} error={problem ? t(problem) : undefined}>
        <SearchSelect
          label={t('autoEvent')}
          placeholder={t('autoEvent')}
          labels={labels}
          items={events}
          value={events.find(({ id }) => id === trigger.eventType) ?? null}
          disabled={disabled}
          onValueChange={(selected) => {
            const next = triggerEntries.find((one) => one.id === selected?.id)
            if (next && next !== entry)
              onChange({ ...form, trigger: next.start(context) })
          }}
        />
        {entry && (
          <Later key={entry.id} deferred={entry.form}>
            {(Part) => (
              <Part
                context={context}
                value={trigger}
                onChange={(next) => onChange({ ...form, trigger: next })}
                disabled={disabled}
                showErrors={showErrors}
              />
            )}
          </Later>
        )}
      </FormGroup>
      <FormGroup label={t('autoOnly')}>
        {conditions.length > 0 && (
          <RadioGroup<'all' | 'any'>
            label={t('autoMatch')}
            labelHidden
            disabled={disabled}
            value={conditionMatch}
            options={matchOptions(t)}
            onValueChange={(value) =>
              onChange({ ...form, conditionMatch: value })
            }
          />
        )}
        <Conditions
          context={context}
          conditions={conditions}
          showErrors={showErrors}
          disabled={disabled}
          onChange={(next) => onChange({ ...form, conditions: next })}
        />
      </FormGroup>
      <Steps
        context={context}
        form={form}
        onChange={onChange}
        newId={props.newId}
        disabled={disabled}
        showErrors={showErrors}
      />
    </>
  )
}
