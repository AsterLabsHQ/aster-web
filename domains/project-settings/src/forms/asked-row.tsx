import { useMessages } from '@aster/i18n/project-settings'
import { FormGroup, Menu, MenuCheckboxItem, Select } from '@aster/ui'
import type { Condition, Field, ItemType } from '../api'
import { isComputed } from '../fields/kinds'
import type { EntryControls } from '../ordered-editor'
import { allRules, answersOf, isNeeded, type Asked, type Rule } from './asked'
import { ConditionEditor, type ConditionEditorProps } from './condition'
import {
  allNeeds,
  conditionOn,
  firstCondition,
  needOf,
  needText,
} from './needs'
import { ruleWords } from './words'

const noRules: ReadonlyMap<Rule, Condition> = new Map()

function RuleEditor({
  rule,
  name,
  condition,
  fields,
  answersOf: answers,
  disabled,
  onChange,
}: ConditionEditorProps & { readonly rule: Rule }) {
  const t = useMessages()
  const { title, fieldLabel, answerLabel } = ruleWords(t, rule, name)
  return (
    <FormGroup label={title}>
      <ConditionEditor
        name={name}
        condition={condition}
        fields={fields}
        fieldLabel={fieldLabel}
        answerLabel={answerLabel}
        answersOf={answers}
        disabled={disabled}
        onChange={onChange}
      />
    </FormGroup>
  )
}

// A field of a form: when it is required, and when people see it or can change it.
export function AskedRow({
  controls: { item, name, focusRequest, onChange },
  hasRules = false,
  type,
  field,
  fields,
  disabled,
}: {
  readonly controls: EntryControls<Asked>
  // Other fields can also show or close it.
  readonly hasRules?: boolean
  readonly type: ItemType
  readonly field: Field | undefined
  // Those that can decide about it.
  readonly fields: readonly Field[]
  readonly disabled: boolean
}) {
  const t = useMessages()
  const flags = { yes: t('itemsYes'), no: t('itemsNo') }
  const always = isNeeded(type, item.id)
  const { need, condition, rules = noRules } = item
  const computed = field !== undefined && isComputed(field)
  // Without a field that could decide, there is no condition to choose.
  const needs = allNeeds.filter(
    (one) => one !== 'condition' || one === need || fields.length > 0,
  )
  // Nobody can change what the project computes.
  const choices = allRules.filter(
    (rule) =>
      rules.has(rule) ||
      (hasRules && fields.length > 0 && !(computed && rule === 'readOnlyWhen')),
  )
  const editor = {
    name,
    fields,
    answersOf: (one: Field) => answersOf(one, flags),
    disabled,
  }
  function setRule(rule: Rule, next: Condition | undefined) {
    const changed = new Map(rules)
    if (next) changed.set(rule, next)
    else changed.delete(rule)
    const { rules: _before, ...rest } = item
    onChange({ ...rest, ...(changed.size > 0 && { rules: changed }) })
  }
  return (
    <div className="flex w-full min-w-0 flex-col gap-2">
      <div className="flex w-full min-w-0 items-center gap-2">
        <div className="w-full min-w-0">{name}</div>
        {!computed && (
          <div className="w-full min-w-0">
            <Select
              label={t('needFor', { name })}
              labelHidden
              size="md"
              disabled={disabled || always}
              options={needs.map((one) => ({
                value: one,
                label: t(needText(one)),
              }))}
              value={always ? needOf(true) : need}
              focusRequest={always ? undefined : focusRequest}
              onValueChange={(value) => {
                const next = allNeeds.find((one) => one === value)
                if (next) {
                  const { condition: _before, ...rest } = item
                  onChange({
                    ...rest,
                    need: next,
                    ...(next === 'condition' &&
                      firstCondition(condition, fields)),
                  })
                }
              }}
            />
          </div>
        )}
        {choices.length > 0 && (
          <Menu
            align="end"
            label={t('rulesOf', { name })}
            trigger={{
              iconOnly: true,
              icon: 'Ellipsis',
              label: t('rulesOf', { name }),
              disabled,
            }}
          >
            {choices.map((rule) => (
              <MenuCheckboxItem
                key={rule}
                checked={rules.has(rule)}
                onCheckedChange={(on) => {
                  setRule(rule, on ? conditionOn(fields.at(0)) : undefined)
                }}
              >
                {ruleWords(t, rule, name).choice}
              </MenuCheckboxItem>
            ))}
          </Menu>
        )}
      </div>
      {!always && need === 'condition' && (
        <ConditionEditor
          {...editor}
          condition={condition}
          onChange={(next) => {
            onChange({ ...item, condition: next })
          }}
        />
      )}
      {[...rules].map(([rule, holds]) => (
        <RuleEditor
          key={rule}
          {...editor}
          rule={rule}
          condition={holds}
          onChange={(next) => {
            setRule(rule, next)
          }}
        />
      ))}
    </div>
  )
}
