import { useLocale } from '@aster/i18n'
import { useMessages } from '@aster/i18n/project-settings'
import { useAnswer } from '@aster/platform'
import {
  Button,
  Description,
  EmptyState,
  FormGroup,
  FormSkeleton,
  SearchSelect,
  Select,
  type Choice,
} from '@aster/ui'
import type { Field, Workflow, WorkflowSelectionRule } from '../api'
import { choiceOf, useSelectLabels } from '../choices'
import { answersOf } from '../forms/asked'
import { OrderedEditor } from '../ordered-editor'
import type { SectionProps } from '../section-props'
import { alternatives, lineChoices, linesReading } from './lines'
import { RuleConditions } from './rule-conditions'
import {
  mostRules,
  newRule,
  type selectionProblem,
  type WorkflowSelection,
} from './selection'

type Problem = ReturnType<typeof selectionProblem>

function problemText(t: ReturnType<typeof useMessages>, problem: Problem) {
  switch (problem?.kind) {
    case 'default':
      return t('workflowRuleDefault')
    case 'rules':
      return t('issueRule')
    case 'workflow':
      return t('workflowRuleMissing', { number: problem.number })
    case 'condition':
      return t('workflowConditionMissing', { number: problem.number })
    case undefined:
      return undefined
  }
}

type Names = {
  readonly fields: readonly Field[]
  readonly workflows: readonly Workflow[]
}

function CurrentSelection({
  current,
  fields,
  workflows,
  lines,
  disabled,
  onResolve,
}: Names & {
  readonly current: WorkflowSelection
  readonly lines: ReadonlyMap<string, Choice> | undefined
  readonly disabled: boolean
  readonly onResolve: (keepMine: boolean) => void
}) {
  const t = useMessages()
  const list = new Intl.ListFormat(useLocale(), { type: 'conjunction' })
  const workflow = (id: string) =>
    workflows.find((one) => one.id === id)?.name ?? t('workflowRuleGone')
  const flags = { yes: t('itemsYes'), no: t('itemsNo') }
  function summary(rule: WorkflowSelectionRule) {
    const when = (rule.conditions ?? []).map(({ fieldId, equals }) => {
      const field = fields.find(({ id }) => id === fieldId)
      const answer =
        field && answersOf(field, flags).find((one) => one.equals === equals)
      return field && answer
        ? t('workflowRuleEquals', { field: field.name, value: answer.label })
        : t('workflowRuleGone')
    })
    if (rule.businessLineKey !== undefined)
      when.unshift(
        lines?.get(rule.businessLineKey)?.label ?? t('workflowRuleLineGone'),
      )
    return t('moveName', {
      from: list.format(when),
      to: workflow(rule.workflowId),
    })
  }
  return (
    <FormGroup label={t('workflowRuleCurrent')}>
      {current.workflowSelectionRules?.map((rule) => (
        <Description key={rule.id}>{summary(rule)}</Description>
      ))}
      <Description>
        {t('moveName', {
          from: t('flowOtherwise'),
          to: workflow(current.workflowId),
        })}
      </Description>
      <div className="flex flex-wrap gap-2">
        <Button
          size="sm"
          disabled={disabled}
          onClick={() => {
            onResolve(false)
          }}
        >
          {t('workflowRuleUseSaved')}
        </Button>
        <Button
          size="sm"
          disabled={disabled || workflows.length === 0}
          onClick={() => {
            onResolve(true)
          }}
        >
          {t('workflowRuleKeep')}
        </Button>
      </div>
    </FormGroup>
  )
}

export function WorkflowEditor({
  api,
  projectId,
  fields,
  workflows,
  value,
  currentFields,
  conflict,
  disabled,
  problem,
  onChange,
  onResolve,
}: Names &
  Pick<SectionProps, 'api' | 'projectId'> & {
    readonly currentFields: readonly Field[]
    readonly value: WorkflowSelection
    readonly conflict: WorkflowSelection | undefined
    readonly disabled: boolean
    readonly problem: Problem
    readonly onChange: (next: WorkflowSelection) => void
    readonly onResolve: (keepMine: boolean) => void
  }) {
  const t = useMessages()
  const labels = useSelectLabels()
  const list = alternatives(useLocale())
  const directory = useAnswer({
    ...linesReading(api, projectId),
    select: (lines) =>
      lines &&
      lineChoices(lines, list, (name) => t('ruleGroupInactive', { name })),
  })
  const lines = directory.state === 'ready' ? directory.value : undefined
  const { workflowId, workflowSelectionRules: rules = [] } = value
  const options = workflows.map(({ id, name }) => ({ value: id, label: name }))
  const selected = (id: string) =>
    workflows.some((one) => one.id === id) ? id : ''
  return (
    <>
      {conflict && (
        <CurrentSelection
          current={conflict}
          fields={currentFields}
          workflows={workflows}
          lines={lines?.byKey}
          disabled={disabled}
          onResolve={onResolve}
        />
      )}
      <Description>{t('workflowRulesHint')}</Description>
      {fields.length === 0 && rules.length === 0 && (
        <Description>{t('workflowRuleNoFields')}</Description>
      )}
      {directory.state === 'loading' && (
        <FormSkeleton single label={t('placesLoading')} />
      )}
      {directory.state === 'failed' && (
        <EmptyState
          title={t('workflowRuleLinesFailed')}
          icon="CircleAlert"
          level={2}
          action={{ label: t('drawerRetry'), onClick: directory.onRetry }}
        />
      )}
      {lines === null && <Description>{t('definitionForbidden')}</Description>}
      <OrderedEditor<WorkflowSelectionRule>
        tall
        label={t('flowFirstRule')}
        error={problemText(t, problem)}
        disabled={disabled}
        items={rules}
        isFixed={() => false}
        nameOf={(_, number) => t('flowRuleNumber', { number })}
        adds={[
          {
            label: t('flowRuleAdd'),
            full:
              rules.length >= mostRules ||
              workflows.length === 0 ||
              (fields.length === 0 && (lines?.items.length ?? 0) === 0),
            newItem: () => newRule(api.newId(), workflows, fields, workflowId),
          },
        ]}
        onChange={(workflowSelectionRules) => {
          onChange({ ...value, workflowSelectionRules })
        }}
        renderItem={({ item, name, focusRequest, onChange: change }) => {
          const { businessLineKey, ...rest } = item
          return (
            <>
              <Select
                label={t('workflowRuleTarget')}
                value={selected(item.workflowId)}
                options={options}
                placeholder={t('workflowRuleGone')}
                disabled={disabled}
                focusRequest={focusRequest}
                onValueChange={(id) => {
                  change({ ...item, workflowId: id })
                }}
              />
              {lines &&
                (lines.items.length > 0 || businessLineKey !== undefined) && (
                  <SearchSelect
                    allowClear
                    label={t('workflowRuleLine')}
                    placeholder={t('workflowRuleAnyLine')}
                    labels={labels}
                    items={lines.items}
                    value={
                      businessLineKey === undefined
                        ? null
                        : (lines.byKey.get(businessLineKey) ??
                          choiceOf(businessLineKey, t('workflowRuleLineGone')))
                    }
                    disabled={disabled}
                    onValueChange={(choice) => {
                      change(
                        choice ? { ...rest, businessLineKey: choice.id } : rest,
                      )
                    }}
                  />
                )}
              {!lines && businessLineKey !== undefined && (
                <Description>{t('workflowRuleLineGone')}</Description>
              )}
              <RuleConditions
                name={name}
                fields={fields}
                conditions={item.conditions ?? []}
                disabled={disabled}
                onChange={(conditions) => {
                  change({ ...item, conditions })
                }}
              />
            </>
          )
        }}
      />
      {workflows.length > 0 &&
        (workflows.length > 1 ||
          rules.length > 0 ||
          problem?.kind === 'default') && (
          <Select
            label={t(rules.length > 0 ? 'flowOtherwise' : 'typeWorkflow')}
            disabled={disabled}
            placeholder={t('workflowRuleGone')}
            options={options}
            value={selected(workflowId)}
            onValueChange={(next) => {
              onChange({ ...value, workflowId: next })
            }}
          />
        )}
    </>
  )
}
