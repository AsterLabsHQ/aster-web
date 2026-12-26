import { useMessages } from '@aster/i18n/project-settings'
import { Input, Select, Switch } from '@aster/ui'
import type { ConclusionOption, FlowNode } from '../api'
import { OrderedEditor, type EntryControls } from '../ordered-editor'
import {
  comments,
  hasFailed,
  longestConclusion,
  mostConclusions,
  newReview,
  outcomes,
  overallChoices,
  reviewChoices,
  reviewIn,
  withOverall,
  type Review,
  type ReviewProblem,
} from './review'
import { ReviewRulesEditor } from './review-rules-editor'

type Translate = ReturnType<typeof useMessages>

function problemText(t: Translate, problem: ReviewProblem | undefined) {
  if (typeof problem === 'object') return undefined
  switch (problem) {
    case 'count':
      return t('flowConclusionCount')
    case 'name':
      return t('flowConclusionMissing')
    case 'long':
      return t('textMost', { most: longestConclusion })
    case 'duplicate':
      return t('flowConclusionDuplicate')
    case 'failed':
      return t('flowConclusionFailed')
    case undefined:
      return undefined
  }
}

function ConclusionRow({
  controls: { item, name, focusRequest, onChange, onEnter },
  disabled,
}: {
  readonly controls: EntryControls<ConclusionOption>
  readonly disabled: boolean
}) {
  const t = useMessages()
  return (
    <div className="flex w-full min-w-0 items-center gap-2">
      <div className="w-full min-w-0">
        <Input
          size="md"
          label={t('optionName', { name })}
          labelHidden
          value={item.name}
          disabled={disabled}
          onChange={(next) => {
            onChange({ ...item, name: next })
          }}
          onEnter={onEnter}
          focusRequest={focusRequest}
        />
      </div>
      <div className="w-full min-w-0">
        <Select
          label={t('flowOutcome', { name })}
          labelHidden
          disabled={disabled}
          options={reviewChoices(t, outcomes)}
          value={item.outcome}
          onValueChange={(value) => {
            const outcome = outcomes.find((one) => one === value)
            if (outcome) onChange({ ...item, outcome })
          }}
        />
      </div>
    </div>
  )
}

export function ReviewEditor({
  node,
  review,
  all,
  disabled,
  newId,
  problem,
  onChange,
}: {
  readonly node: FlowNode | undefined
  readonly review: Review | undefined
  readonly all: boolean
  readonly disabled: boolean
  readonly newId: () => string
  readonly problem: ReviewProblem | undefined
  readonly onChange: (review: Review | undefined) => void
}) {
  const t = useMessages()
  return (
    <>
      <Switch
        label={t('flowReview')}
        checked={review !== undefined}
        disabled={disabled}
        onCheckedChange={(checked) => {
          onChange(
            checked
              ? (reviewIn('same', node) ??
                  newReview(newId, t('flowPassed'), t('flowFailed')))
              : undefined,
          )
        }}
      />
      {review && (
        <>
          <OrderedEditor<ConclusionOption>
            label={t('flowConclusions')}
            adds={[
              {
                label: t('flowConclusionAdd'),
                full: review.options.length >= mostConclusions,
                newItem: () => ({
                  id: newId(),
                  name: '',
                  outcome: outcomes[2],
                }),
              },
            ]}
            error={problemText(t, problem)}
            disabled={disabled}
            items={review.options}
            nameOf={({ name }, number) =>
              name.trim() || t('flowConclusionNumber', { number })
            }
            onChange={(options) => {
              onChange({ ...review, options })
            }}
            renderItem={(controls) => (
              <ConclusionRow controls={controls} disabled={disabled} />
            )}
          />
          <Select
            label={t('flowComment')}
            disabled={disabled}
            options={reviewChoices(t, comments)}
            value={review.comment}
            onValueChange={(value) => {
              const comment = comments.find((one) => one === value)
              if (comment) onChange({ ...review, comment })
            }}
          />
          {hasFailed(review) && (
            <Switch
              label={t('flowRequirePass')}
              description={t('flowRequirePassDetail')}
              checked={review.requirePass}
              disabled={disabled}
              onCheckedChange={(requirePass) => {
                onChange({ ...review, requirePass })
              }}
            />
          )}
          {all && (
            <Select
              label={t('flowOverall')}
              disabled={disabled}
              options={reviewChoices(t, overallChoices)}
              value={review.overall}
              onValueChange={(value) => {
                const overall = overallChoices.find((one) => one === value)
                if (overall) onChange(withOverall(review, overall, newId))
              }}
            />
          )}
          {all && review.overall === 'rule' && (
            <ReviewRulesEditor
              review={review}
              disabled={disabled}
              newId={newId}
              onChange={onChange}
            />
          )}
        </>
      )}
    </>
  )
}
