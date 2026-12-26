import { useMessages } from '@aster/i18n/project-settings'
import { Description, Input, SearchSelect, Select } from '@aster/ui'
import type { ReactNode } from 'react'
import type { ConclusionOption } from '../api'
import { choiceOf, useSelectLabels } from '../choices'
import { OrderedEditor, type EntryControls } from '../ordered-editor'
import { PartChoice } from '../part-choice'
import type { Review } from './review'
import {
  comparisons,
  firstRule,
  mostRules,
  needsPercent,
  type RuleValue,
} from './review-rules'

type Choices = {
  readonly options: readonly ConclusionOption[]
  readonly disabled: boolean
}

function Result({
  options,
  disabled,
  label,
  value,
  onChange,
}: Choices & {
  readonly label: string
  readonly value: string
  readonly onChange: (id: string) => void
}) {
  const t = useMessages()
  const labels = useSelectLabels()
  const items = options.map(({ id, name }) => choiceOf(id, name))
  return (
    <SearchSelect
      label={label}
      placeholder={t('flowPickConclusion')}
      items={items}
      value={items.find(({ id }) => id === value) ?? null}
      disabled={disabled}
      labels={labels}
      onValueChange={(choice) => {
        if (choice) onChange(choice.id)
      }}
    />
  )
}

function RuleFields({
  left,
  right,
}: {
  readonly left: ReactNode
  readonly right?: ReactNode
}) {
  return (
    <div className="flex w-full min-w-0 gap-2">
      <div className="w-full min-w-0">{left}</div>
      <div className="w-full min-w-0">{right}</div>
    </div>
  )
}

function RuleRow({
  controls: { item, focusRequest, onChange, onEnter },
  options,
  disabled,
}: Choices & { readonly controls: EntryControls<RuleValue> }) {
  const t = useMessages()
  if (item.kind === 'foreign')
    return <Description>{t('flowRuleElsewhere')}</Description>
  const { rule } = item
  const ratio = needsPercent(rule.comparison)
  const percent = rule.percent.trim() || t('flowRuleN')
  const labels = {
    veto: t('flowRuleAny'),
    unanimous: t('flowRuleEvery'),
    at_least: t('flowRuleAtLeast', { percent }),
    more_than: t('flowRuleOver', { percent }),
  }
  return (
    <>
      <Select
        label={t('flowRuleWhen')}
        options={comparisons.map((value) => ({
          value,
          label: labels[value],
        }))}
        value={rule.comparison}
        disabled={disabled}
        focusRequest={focusRequest}
        onValueChange={(value) => {
          const comparison = comparisons.find((one) => one === value)
          if (comparison) onChange({ ...item, rule: { ...rule, comparison } })
        }}
      />
      {ratio && (
        <RuleFields
          left={
            <Input
              size="md"
              label={t('flowRulePercent')}
              value={rule.percent}
              disabled={disabled}
              onChange={(next) => {
                onChange({ ...item, rule: { ...rule, percent: next } })
              }}
              onEnter={onEnter}
            />
          }
        />
      )}
      <RuleFields
        left={
          <PartChoice
            label={t(ratio ? 'flowRuleChoose' : 'flowRuleChooses')}
            placeholder={t('flowPickConclusions')}
            parts={options}
            value={rule.whenOptionIds}
            disabled={disabled}
            onChange={(whenOptionIds) => {
              onChange({ ...item, rule: { ...rule, whenOptionIds } })
            }}
          />
        }
        right={
          <Result
            label={t('flowRuleThen')}
            options={options}
            value={rule.optionId}
            disabled={disabled}
            onChange={(optionId) => {
              onChange({ ...item, rule: { ...rule, optionId } })
            }}
          />
        }
      />
    </>
  )
}

export function ReviewRulesEditor({
  review,
  disabled,
  newId,
  onChange,
}: {
  readonly review: Review
  readonly disabled: boolean
  readonly newId: () => string
  readonly onChange: (review: Review) => void
}) {
  const t = useMessages()
  return (
    <>
      <OrderedEditor<RuleValue>
        tall
        label={t('flowFirstRule')}
        adds={[
          {
            label: t('flowRuleAdd'),
            full: review.rules.length >= mostRules,
            newItem: () => firstRule(review.options, newId()),
          },
        ]}
        disabled={disabled}
        items={review.rules}
        nameOf={(_, number) => t('flowRuleNumber', { number })}
        canFocusItem={(item) => item.kind === 'owners'}
        onChange={(rules) => {
          onChange({ ...review, rules })
        }}
        renderItem={(controls) => (
          <RuleRow
            controls={controls}
            options={review.options}
            disabled={disabled}
          />
        )}
      />
      <Result
        label={t('flowOtherwise')}
        options={review.options}
        value={review.fallbackOptionId}
        disabled={disabled}
        onChange={(fallbackOptionId) => {
          onChange({ ...review, fallbackOptionId })
        }}
      />
    </>
  )
}
