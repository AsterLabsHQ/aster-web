import { useMessages } from '@aster/i18n/project-settings'
import { Description, Select } from '@aster/ui'
import type { Field, FlowEdge } from '../api'
import { answersOf } from '../forms/asked'
import { ConditionEditor } from '../forms/condition'
import { PartChoice } from '../part-choice'
import type { Review } from './review'
import { ruleTexts, ruleWith } from './texts'
import { ruleOf, rulesFor, withRule, withWay } from './ways'

type WaysProps = {
  readonly ways: readonly FlowEdge[]
  // Those that can decide.
  readonly fields: readonly Field[]
  readonly review: Review | undefined
  readonly disabled: boolean
  readonly onChange: (ways: readonly FlowEdge[]) => void
}

function Way({
  way,
  name,
  ways,
  fields,
  review,
  disabled,
  onChange,
}: { readonly way: FlowEdge; readonly name: string } & WaysProps) {
  const t = useMessages()
  const flags = { yes: t('itemsYes'), no: t('itemsNo') }
  const rule = ruleOf(way)
  return (
    <div className="flex w-full min-w-0 flex-col gap-2">
      <Select
        label={t('flowTo', { name })}
        disabled={disabled}
        options={ruleTexts(t, rulesFor(ways, way, fields, review))}
        value={rule}
        onValueChange={(value) => {
          const next = ruleWith(value)
          if (next) onChange(withWay(ways, withRule(way, next, fields)))
        }}
      />
      {rule === 'review' && review && (
        <PartChoice
          label={t('flowConclusionsFor', { name })}
          placeholder={t('flowPickConclusions')}
          parts={review.options}
          value={way.conclusionIds ?? []}
          disabled={disabled}
          onChange={(conclusionIds) => {
            onChange(withWay(ways, { ...way, conclusionIds }))
          }}
        />
      )}
      {rule === 'condition' && (
        <ConditionEditor
          name={name}
          condition={way.condition}
          fields={fields}
          fieldLabel={t('flowField', { name })}
          answerLabel={t('flowAnswer', { name })}
          answersOf={(field) => answersOf(field, flags)}
          disabled={disabled}
          onChange={(condition) => {
            onChange(withWay(ways, { ...way, condition }))
          }}
        />
      )}
    </div>
  )
}

// Which of the ways on an item takes after a node.
export function WaysEditor({
  ways,
  nameOf,
  fields,
  review,
  disabled,
  onChange,
}: { readonly nameOf: (nodeId: string) => string } & WaysProps) {
  const t = useMessages()
  return (
    <>
      <Description>{t('flowWaysDetail')}</Description>
      {ways.map((way) => (
        <Way
          key={way.to}
          way={way}
          name={nameOf(way.to)}
          ways={ways}
          fields={fields}
          review={review}
          disabled={disabled}
          onChange={onChange}
        />
      ))}
    </>
  )
}
