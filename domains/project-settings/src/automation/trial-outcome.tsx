import { useMessages } from '@aster/i18n/automation'
import { ActionList, Description, ErrorMessage } from '@aster/ui'
import { Conflict } from './conflict'
import { usePreview, type Project } from './data'
import { failureText, Reading } from './feedback'
import type { Rule, StepResult, Refusal, Result } from './port'
import { reasonText, statusText } from './results'
import { StepResults, Timing, useTime } from './runs'
import { nodesOf } from './selectors'
import type { CollectionTrial, PreviewTarget } from './trial'

type Props = { readonly project: Project; readonly rule: Rule }

function Matches({
  project,
  rule,
  result,
}: Props & { result: CollectionTrial<StepResult> }) {
  const t = useMessages()
  const time = useTime(rule.trigger)
  const { nextScheduledFor, filterDate, samples, truncated, actionIssue } =
    result
  return (
    <>
      <Description>
        {nextScheduledFor !== undefined && nextScheduledFor !== ''
          ? t('autoScheduledFor', { time: time(nextScheduledFor) })
          : t('autoNoOccurrence')}
      </Description>
      {filterDate !== undefined && filterDate !== '' && (
        <Description>{t('autoFilterDate', { date: filterDate })}</Description>
      )}
      {actionIssue && (
        <ErrorMessage>{t(reasonText(actionIssue.code))}</ErrorMessage>
      )}
      <ActionList
        label={t('autoMatches')}
        empty={t('autoNoMatches')}
        rows={samples.map((sample) => ({
          id: sample.recordId,
          name: sample.title,
          to: project.links.item(sample.recordId),
          meta:
            sample.actionStatus &&
            t(statusText({ status: sample.actionStatus })),
          detail: sample.reasonCode && t(reasonText(sample.reasonCode)),
          panel: sample.steps && (
            <StepResults project={project} rule={rule} result={sample} />
          ),
        }))}
      />
      {truncated && <Description>{t('autoMoreMatches')}</Description>}
    </>
  )
}

export function Outcome({
  project,
  rule,
  target,
}: Props & { target: PreviewTarget }) {
  const answer = usePreview(project, rule, target)
  return (
    <Reading answer={answer}>
      {(result) => (
        <ResultDetails project={project} rule={rule} result={result} />
      )}
    </Reading>
  )
}

function ResultDetails({
  project,
  rule,
  result,
}: Props & {
  readonly result: Result | CollectionTrial<StepResult> | Refusal
}) {
  const t = useMessages()
  if (typeof result === 'string')
    return (
      <>
        <ErrorMessage>{t(failureText(result))}</ErrorMessage>
        {result === 'stale' && <Conflict project={project} id={rule.id} />}
      </>
    )
  if ('samples' in result)
    return <Matches project={project} rule={rule} result={result} />
  const node = nodesOf(project.definition, rule.trigger).find(
    ({ id }) => id === result.sourceNodeId,
  )
  return (
    <>
      <Description>{t(statusText(result))}</Description>
      <Timing rule={rule} result={result} />
      {node && (
        <Description>{t('autoTrialSource', { name: node.name })}</Description>
      )}
      {result.reasonCode !== undefined && result.reasonCode !== '' && (
        <Description>{t(reasonText(result.reasonCode))}</Description>
      )}
      {result.status === 'failed' && (
        <Description>{t('autoAtomic')}</Description>
      )}
      <StepResults project={project} result={result} rule={rule} />
    </>
  )
}
