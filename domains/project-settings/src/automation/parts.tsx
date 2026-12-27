import { useMessages } from '@aster/i18n/automation'
import {
  Description,
  FormGroup,
  RadioGroup,
  SearchSelect,
  Select,
} from '@aster/ui'
import { useState } from 'react'
import { choiceOf, useSelectLabels } from '../choices'
import { Later } from '../later'
import { OrderedEditor } from '../ordered-editor'
import { Conditions } from './conditions'
import type { Form, Row } from './model'
import { afterSteps, collectionIssue, isRecurring } from './plan'
import type { Context, Step, Trigger } from './port'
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
  const [drafts, setDrafts] = useState<
    ReadonlyMap<string, ReadonlyMap<Step['kind'], Step>>
  >(() => new Map())
  const steps = rows.map((row) => row.value)
  const end = afterSteps(context, steps)
  const once = stepEntries.filter(
    (entry) =>
      !entry.maxOne || !rows.some((row) => row.value.kind === entry.id),
  )
  const choices = once.filter((entry) => !entry.unavailable?.(end))
  const reasons = once
    .map((entry) => entry.unavailable?.(end))
    .filter((reason) => reason !== undefined)
  return (
    <>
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
        onChange={(next) => {
          if (next.length < rows.length)
            setDrafts(
              new Map(
                [...drafts].filter(([id]) => next.some((one) => one.id === id)),
              ),
            )
          onChange({ ...form, rows: next })
        }}
        renderItem={({
          item: { id, value },
          focusRequest,
          onChange: change,
        }) => {
          const entry = stepEntry(value.kind)
          if (!entry) return null
          const index = rows.findIndex((row) => row.id === id)
          const current = afterSteps(context, steps.slice(0, index))
          const available = once.filter((one) => !one.unavailable?.(current))
          const problem =
            entry.unavailable?.(current) ??
            (showErrors ? entry.problem(value, current) : undefined)
          return (
            <>
              <Select
                label={t('autoAction')}
                options={stepEntries
                  .filter(
                    (one) => one.id === value.kind || available.includes(one),
                  )
                  .map((one) => ({
                    value: one.id,
                    label: t(one.label),
                  }))}
                value={value.kind}
                disabled={disabled}
                focusRequest={focusRequest}
                error={problem && t(problem)}
                onValueChange={(kind) => {
                  const next = available.find((one) => one.id === kind)
                  if (next && next !== entry) {
                    const saved = drafts.get(id)
                    setDrafts(
                      new Map(drafts).set(
                        id,
                        new Map(saved).set(value.kind, value),
                      ),
                    )
                    change({
                      id,
                      value: saved?.get(next.id) ?? next.start(current),
                    })
                  }
                }}
              />
              <Later key={entry.id} deferred={entry.form}>
                {(Part) => (
                  <Part
                    value={value}
                    onChange={(next) => {
                      change({ id, value: next })
                    }}
                    context={current}
                    disabled={disabled}
                    showErrors={showErrors}
                  />
                )}
              </Later>
            </>
          )
        }}
      />
      {rows.length < 10 &&
        reasons.map((reason) => (
          <Description key={reason}>{t(reason)}</Description>
        ))}
    </>
  )
}

export function Parts(props: Props) {
  const { form, context, onChange, disabled, showErrors } = props
  const t = useMessages()
  const labels = useSelectLabels()
  const { trigger, conditionMatch, conditions } = form
  const entry = triggerEntry(trigger.eventType)
  const problem = showErrors ? entry?.problem(trigger, context) : undefined
  const [drafts, setDrafts] = useState<
    ReadonlyMap<Trigger['eventType'], Trigger>
  >(() => new Map())
  const recurring = isRecurring(trigger)
  const digestChannel = recurring ? form.rows.at(0)?.value.channelId : undefined
  const destination = context.definition.channels.find(
    ({ id }) => id === digestChannel,
  )
  const countIssue = collectionIssue(trigger, conditions.length)
  const events = triggerEntries
    .filter(({ id }) => (id === 'automation.recurring_scheduled') === recurring)
    .map(({ id, label, icon }) => choiceOf(id, t(label), icon))
  return (
    <>
      <FormGroup label={t('autoWhen')} error={problem ? t(problem) : undefined}>
        <SearchSelect
          label={t('autoEvent')}
          placeholder={t('autoEvent')}
          labels={labels}
          items={events}
          value={events.find(({ id }) => id === trigger.eventType) ?? null}
          disabled={disabled || recurring}
          onValueChange={(selected) => {
            const next = triggerEntries.find((one) => one.id === selected?.id)
            if (next && next !== entry && !recurring) {
              setDrafts(new Map(drafts).set(trigger.eventType, trigger))
              onChange({
                ...form,
                trigger: drafts.get(next.id) ?? next.start(context),
              })
            }
          }}
        />
        {!recurring && <Description>{t('autoDigestOnly')}</Description>}
        {entry && (
          <Later key={entry.id} deferred={entry.form}>
            {(Part) => (
              <Part
                context={context}
                value={trigger}
                onChange={(next) => {
                  onChange({ ...form, trigger: next })
                }}
                disabled={disabled}
                showErrors={showErrors}
              />
            )}
          </Later>
        )}
      </FormGroup>
      {recurring ? (
        <FormGroup label={t('autoThen')}>
          <Description>{t('thenDigest')}</Description>
          {digestChannel !== undefined && digestChannel !== '' && (
            <Description>
              {destination
                ? t(
                    destination.kind === 'webhook'
                      ? 'thenWebhook'
                      : 'thenFeishu',
                    { name: destination.name },
                  )
                : t('thenChannelMissing')}
            </Description>
          )}
          <Description>{t('autoDigestFixed')}</Description>
        </FormGroup>
      ) : (
        <>
          <FormGroup
            label={t('autoOnly')}
            error={countIssue && showErrors ? t(countIssue) : undefined}
          >
            {trigger.collection && (
              <Description>{t('autoCollectionCount')}</Description>
            )}
            {conditions.length > 0 && (
              <RadioGroup<'all' | 'any'>
                label={t('autoMatch')}
                labelHidden
                disabled={disabled}
                value={conditionMatch}
                options={matchOptions(t)}
                onValueChange={(value) => {
                  onChange({ ...form, conditionMatch: value })
                }}
              />
            )}
            <Conditions
              context={context}
              conditions={conditions}
              limit={20 - (trigger.collection?.filters?.length ?? 0)}
              showErrors={showErrors}
              disabled={disabled}
              onChange={(next) => {
                onChange({ ...form, conditions: next })
              }}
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
      )}
    </>
  )
}
