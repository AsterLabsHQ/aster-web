import { useMessages } from '@aster/i18n/automation'
import {
  Button,
  Description,
  ErrorMessage,
  FormGroup,
  SearchSelect,
  type Choice,
} from '@aster/ui'
import { useState } from 'react'
import { choiceOf, useSelectLabels } from '../choices'
import { useEvents, useItems, usePreview, type Project } from './data'
import { failureText, More, Reading } from './feedback'
import type { Event, Rule } from './port'
import { triggerEntries } from './registry'
import { reasonText, statusText } from './results'
import { StepResults, useTime } from './runs'

type Props = { readonly project: Project; readonly rule: Rule }
type Trial = { readonly eventId: string; readonly number: number }

function Outcome({ project, rule, trial }: Props & { trial: Trial }) {
  const t = useMessages()
  const answer = usePreview(project, rule, trial.eventId, trial.number)
  return (
    <Reading answer={answer}>
      {(result) =>
        typeof result === 'string' ? (
          <ErrorMessage>{t(failureText(result))}</ErrorMessage>
        ) : (
          <>
            <Description>{t(statusText(result))}</Description>
            {result.reasonCode && (
              <Description>{t(reasonText(result.reasonCode))}</Description>
            )}
            {result.status === 'failed' && (
              <Description>{t('autoAtomic')}</Description>
            )}
            <StepResults project={project} result={result} rule={rule} />
          </>
        )
      }
    </Reading>
  )
}

function Events({ project, rule, id }: Props & { id: string }) {
  const t = useMessages()
  const labels = useSelectLabels()
  const time = useTime()
  const { answer, more } = useEvents(project, id)
  const [event, setEvent] = useState<Choice | null>(null)
  const [trial, setTrial] = useState<Trial>()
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
            onValueChange={(next) => {
              setEvent(next)
              setTrial(undefined)
            }}
          />
        )}
        <div className="flex flex-wrap items-center gap-2">
          <More more={more} />
          {event && (
            <Button
              size="sm"
              onClick={() => {
                setTrial({
                  eventId: event.id,
                  number: (trial?.number ?? 0) + 1,
                })
              }}
            >
              {t('autoPreview')}
            </Button>
          )}
        </div>
        {trial && <Outcome project={project} rule={rule} trial={trial} />}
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
            displayCode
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
        <Events key={item.id} project={project} rule={rule} id={item.id} />
      )}
    </>
  )
}

// The server trials a recorded event against a saved revision. Selecting an
// item or changing a field must never publish anything.
export function TryRule({ project, rule }: Props) {
  const t = useMessages()
  const { typeId } = rule.trigger
  return (
    <FormGroup label={t('autoTry')}>
      <Description>{t('autoTrialHint')}</Description>
      {typeId && <PickItem project={project} rule={rule} typeId={typeId} />}
    </FormGroup>
  )
}
