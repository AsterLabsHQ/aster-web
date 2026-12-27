import { useMessages } from '@aster/i18n/automation'
import {
  Button,
  Description,
  FormGroup,
  SearchSelect,
  type Choice,
} from '@aster/ui'
import { useState } from 'react'
import { choiceOf, useSelectLabels } from '../choices'
import { useEvents, useItems, type Project } from './data'
import { More, Reading } from './feedback'
import { PartChoice } from './part-choice'
import type { Event, Rule } from './port'
import { triggerEntries } from './registry'
import { useTime } from './runs'
import { nodesOf } from './selectors'
import type { PreviewTarget } from './trial'
import { Outcome } from './trial-outcome'

type Props = { readonly project: Project; readonly rule: Rule }

function Trial({ project, rule, target }: Props & { target: PreviewTarget }) {
  const t = useMessages()
  const [attempt, setAttempt] = useState(0)
  return (
    <>
      <div className="flex">
        <Button
          size="sm"
          onClick={() => {
            setAttempt(attempt + 1)
          }}
        >
          {t('autoPreview')}
        </Button>
      </div>
      {attempt > 0 && (
        <Outcome key={attempt} project={project} rule={rule} target={target} />
      )}
    </>
  )
}

function Events({ project, rule, id }: Props & { id: string }) {
  const t = useMessages()
  const labels = useSelectLabels()
  const time = useTime()
  const { answer, more } = useEvents(project, id)
  const [event, setEvent] = useState<Choice | null>(null)
  function eventChoice(item: Event) {
    const entry = triggerEntries.find((one) => one.id === item.type)
    if (!entry) return []
    return [
      choiceOf(
        item.id,
        t('autoEventAt', {
          event: t(entry.label),
          time: time(item.occurredAt),
        }),
        entry.icon,
      ),
    ]
  }
  function picker(events: readonly Choice[]) {
    return (
      <>
        {events.length === 0 ? (
          <Description>{t('autoNoEvents')}</Description>
        ) : (
          <SearchSelect
            label={t('autoHistoryEvent')}
            labels={labels}
            placeholder={t('autoChooseEvent')}
            items={events}
            value={event}
            onValueChange={setEvent}
          />
        )}
        <More more={more} />
        {event && (
          <Trial
            key={event.id}
            project={project}
            rule={rule}
            target={{ eventId: event.id }}
          />
        )}
      </>
    )
  }
  return (
    <Reading answer={answer}>
      {(pages) =>
        picker(pages.flatMap((page) => page.items.flatMap(eventChoice)))
      }
    </Reading>
  )
}

function searchPhase(state: ReturnType<typeof useItems>['state']) {
  return state === 'loading' ? ('searching' as const) : state
}

function ItemTrial({ project, rule, id }: Props & { id: string }) {
  const t = useMessages()
  const [nodeId, setNodeId] = useState('')
  const { trigger } = rule
  if (!trigger.deadline && !trigger.dwell)
    return <Events project={project} rule={rule} id={id} />
  const nodes =
    trigger.workflowId !== undefined &&
    trigger.workflowId !== '' &&
    (trigger.statusId === undefined || trigger.statusId === '') &&
    (trigger.nodeId === undefined || trigger.nodeId === '')
      ? nodesOf(project.definition, trigger).filter(
          (node) => !trigger.nodeIds || trigger.nodeIds.includes(node.id),
        )
      : []
  return (
    <>
      {nodes.length > 1 && (
        <PartChoice
          optional
          label={t('whenNodeName')}
          prompt={t('autoTrialFirstNode')}
          parts={nodes}
          value={nodeId}
          onChange={setNodeId}
          disabled={false}
          showErrors={false}
        />
      )}
      <Trial
        key={nodeId}
        project={project}
        rule={rule}
        target={{ recordId: id, ...(nodeId && { nodeId }) }}
      />
    </>
  )
}

function PickItem({
  project,
  rule,
  typeId,
}: Props & { readonly typeId: string }) {
  const t = useMessages()
  const labels = useSelectLabels()
  const [query, setQuery] = useState('')
  const [item, setItem] = useState<Choice | null>(null)
  const found = useItems(project, typeId, query)
  const items =
    found.state === 'ready'
      ? found.value.map(({ id, title, displayCode }) =>
          choiceOf(
            id,
            displayCode !== undefined && displayCode !== ''
              ? t('autoItemName', { code: displayCode, title })
              : title,
          ),
        )
      : []
  return (
    <>
      <SearchSelect
        allowClear
        label={t('autoChooseItem')}
        placeholder={t('autoFind')}
        labels={{ ...labels, search: t('autoFind'), failed: t('searchFailed') }}
        items={items}
        value={item}
        search={{
          query,
          onQueryChange: setQuery,
          phase: searchPhase(found.state),
        }}
        onValueChange={setItem}
      />
      {item && (
        <ItemTrial key={item.id} project={project} rule={rule} id={item.id} />
      )}
    </>
  )
}

export function TryRule({ project, rule }: Props) {
  const t = useMessages()
  const { typeId, eventType, dwell, deadline } = rule.trigger
  const collection = eventType === 'automation.collection_scheduled'
  if (collection || eventType === 'automation.recurring_scheduled')
    return (
      <FormGroup label={t('autoTrySchedule')}>
        <Description>
          {t(collection ? 'autoTryCollection' : 'autoTryDigest')}
        </Description>
        <Trial project={project} rule={rule} target={eventType} />
      </FormGroup>
    )
  return (
    <FormGroup label={t('autoTry')}>
      <Description>
        {t(dwell || deadline ? 'autoTryDate' : 'autoTrialHint')}
      </Description>
      {typeId !== undefined && typeId !== '' && (
        <PickItem project={project} rule={rule} typeId={typeId} />
      )}
    </FormGroup>
  )
}
