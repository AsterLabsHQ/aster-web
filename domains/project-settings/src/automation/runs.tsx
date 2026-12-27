import { useLocale } from '@aster/i18n'
import { useMessages } from '@aster/i18n/automation'
import {
  ActionList,
  Description,
  PlaceLink,
  Tag,
  type ActionRow,
} from '@aster/ui'
import { useState } from 'react'
import { useLastRun, useRevision, useRuns, type Project } from './data'
import { More, Reading } from './feedback'
import type { Result, Rule, Run, StepResult, Trigger } from './port'
import { ruleLine, stepLabel, stepLine } from './registry'
import { deliveryText, reasonText, statusText, stepReason } from './results'
import { timeOf } from './time'

export function useTime(trigger?: Trigger) {
  return timeOf(useMessages(), useLocale(), trigger)
}

export function LastRun({ project, rule }: { project: Project; rule: Rule }) {
  const t = useMessages()
  const time = useTime(rule.trigger)
  const answer = useLastRun(project, rule.id)
  if (answer.state === 'loading') return t('placesLoading')
  if (answer.state === 'failed') return t('autoLastFailed')
  const run = answer.value
  if (!run) return t('autoNever')
  return (
    <Tag hue={run.status === 'failed' ? 'red' : 'gray'}>
      {t('autoLast', {
        date: time(run.processedAt),
        status: t(statusText(run)),
      })}
    </Tag>
  )
}

function skippedReasons({ recipientResolution }: StepResult) {
  return Array.from(
    new Set(
      recipientResolution?.flatMap(({ skipped }) =>
        skipped.map((one) => reasonText(one.reasonCode)),
      ),
    ),
  )
}

function Extra({ project, step }: { project: Project; step: StepResult }) {
  const t = useMessages()
  const {
    resultRecordId,
    assigneeResult,
    recipientResolution,
    channelDelivery,
  } = step
  const recipients = new Set(
    recipientResolution?.flatMap((resolution) => resolution.memberIds),
  )
  const skipped = skippedReasons(step)
  return (
    <>
      {assigneeResult && (
        <Description>
          {t('autoAssignedCount', { count: assigneeResult.assignedCount })}
          {assigneeResult.excludedCount > 0 &&
            t('autoExcluded', { count: assigneeResult.excludedCount })}
        </Description>
      )}
      {recipientResolution && (
        <Description>
          {t('autoRecipientCount', { count: recipients.size })}
        </Description>
      )}
      {skipped.map((reason) => (
        <Description key={reason}>{t(reason)}</Description>
      ))}
      {channelDelivery && (
        <Description>{t(deliveryText(channelDelivery.status))}</Description>
      )}
      {resultRecordId !== undefined && resultRecordId !== '' && (
        <PlaceLink to={project.links.item(resultRecordId)}>
          {t('autoResultItem')}
        </PlaceLink>
      )}
    </>
  )
}

export function StepResults({
  result,
  project,
  rule,
}: {
  result: Partial<Pick<Result, 'steps' | 'status' | 'reasonCode'>>
  project: Project
  rule?: Rule
}) {
  const t = useMessages()
  const steps = result.steps
  if (steps === undefined || steps.length === 0)
    return <Description>{t('autoNoSteps')}</Description>
  function row(step: StepResult, index: number): ActionRow {
    const reason = stepReason(step, result)
    const original = rule?.actions.at(index)
    const action =
      original && original.kind === step.kind
        ? stepLine(t, project.definition, original)
        : stepLabel(t, step.kind)
    const extra =
      step.assigneeResult !== undefined ||
      step.channelDelivery !== undefined ||
      (step.resultRecordId !== undefined && step.resultRecordId !== '') ||
      step.recipientResolution !== undefined
    return {
      id: String(index),
      name: t('autoStep', { position: index + 1, action }),
      meta: t(statusText(step)),
      detail: reason && t(reason),
      panel: extra && <Extra project={project} step={step} />,
    }
  }
  return <ActionList label={t('autoStepResults')} rows={steps.map(row)} />
}

export function Timing({ rule, result }: { rule: Rule; result: Result }) {
  const t = useMessages()
  const time = useTime(rule.trigger)
  return (
    <>
      {result.sourceEnteredAt !== undefined &&
        result.sourceEnteredAt !== '' && (
          <Description>
            {t('autoEnteredAt', { time: time(result.sourceEnteredAt) })}
          </Description>
        )}
      {result.scheduledFor !== undefined && result.scheduledFor !== '' && (
        <Description>
          {t('autoScheduledFor', { time: time(result.scheduledFor) })}
        </Description>
      )}
    </>
  )
}

// A run can precede the latest edit. Only its own revision can explain its steps.
function Revision({ project, run }: { project: Project; run: Run }) {
  const t = useMessages()
  const answer = useRevision(project, run.ruleId, run.ruleRevision)
  return (
    <Reading answer={answer}>
      {(rule) => (
        <>
          <Description>
            {t('autoVersion', {
              revision: run.ruleRevision,
              summary: ruleLine(t, project.definition, rule),
            })}
          </Description>
          <Timing rule={rule} result={run} />
        </>
      )}
    </Reading>
  )
}

export function Runs({ project, rule }: { project: Project; rule: Rule }) {
  const t = useMessages()
  const time = useTime(rule.trigger)
  const { answer, more } = useRuns(project, rule.id)
  const [shown, setShown] = useState<string>()
  function row(run: Run): ActionRow {
    const open = shown === run.id
    return {
      id: run.id,
      name: time(run.processedAt),
      tag: (
        <Tag hue={run.status === 'failed' ? 'red' : 'gray'}>
          {t(statusText(run))}
        </Tag>
      ),
      detail:
        run.reasonCode !== undefined && run.reasonCode !== ''
          ? t(reasonText(run.reasonCode))
          : run.reasonCode,
      actionLabel: t(open ? 'autoHideVersion' : 'autoShowVersion'),
      actionExpanded: open,
      onAction: () => {
        setShown(open ? undefined : run.id)
      },
      panel: (
        <div className="flex flex-col gap-2">
          {run.sourceRecordId !== undefined && run.sourceRecordId !== '' && (
            <PlaceLink to={project.links.item(run.sourceRecordId)}>
              {t('autoItem')}
            </PlaceLink>
          )}
          {run.status === 'failed' && (
            <Description>{t('autoAtomic')}</Description>
          )}
          {open && <Revision project={project} run={run} />}
          {!run.steps &&
            run.resultRecordId !== undefined &&
            run.resultRecordId !== '' && (
              <PlaceLink to={project.links.item(run.resultRecordId)}>
                {t('autoResultItem')}
              </PlaceLink>
            )}
          {!run.steps && run.channelDelivery && (
            <Description>
              {t(deliveryText(run.channelDelivery.status))}
            </Description>
          )}
          <StepResults project={project} result={run} />
        </div>
      ),
    }
  }
  return (
    <Reading answer={answer}>
      {(pages) => (
        <ActionList
          label={t('autoRuns')}
          rows={pages.flatMap((page) => page.items.map(row))}
          empty={t('autoNoRuns')}
          footer={<More more={more} />}
        />
      )}
    </Reading>
  )
}
