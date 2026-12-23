import { useMessages } from '@aster/i18n'
import type {
  ActivityChange,
  ActivityGroup,
  ActivityValue,
  CalendarDate,
} from '@aster/ui'
import { useDateTexts } from '../dates'
import { isFormatted, useFieldTexts } from '../field-kinds'
import { toPerson, useNames, usePersonOf } from '../people'
import type { WorkItemFieldType, WorkItemPeople, WorkItemValue } from '../types'
import type { useMomentTexts } from '../moments'
import type { RecordDetail, RecordEvent, RecordType } from './api'
import { stepsOf, type RecordStep } from './history'

// The lines of the feed for the events of the server.
export function useHistoryLines({
  detail,
  type,
  people,
  today,
  moment,
}: {
  readonly detail: RecordDetail
  readonly type: RecordType
  readonly people: WorkItemPeople
  readonly today: CalendarDate
  readonly moment: ReturnType<typeof useMomentTexts>
}) {
  const t = useMessages()
  const { flags, amount } = useFieldTexts()
  const { date, range } = useDateTexts(today)
  const personOf = usePersonOf(people)
  const names = useNames()
  function textFor(
    kind: WorkItemFieldType,
    value: WorkItemValue | undefined,
  ): ActivityValue {
    switch (value?.kind) {
      case undefined:
        return { text: t('historyEmpty') }
      case 'text':
        return { text: amount(kind, value.text) }
      case 'flag': {
        const { label, hue } = value.on ? flags.on : flags.off
        return { text: label, hue }
      }
      case 'dates': {
        const { start, end } = value
        return {
          text: kind.kind === 'date' && start ? date(start) : range(start, end),
        }
      }
      case 'ids': {
        if (kind.kind === 'tags')
          return { text: names(value.ids.map((name) => ({ name }))) }
        if (kind.kind !== 'options')
          return {
            text: names(
              value.ids
                .map(personOf)
                .filter((person) => person !== undefined)
                .map(toPerson),
            ),
          }
        // An option can be gone from the type since then.
        const chosen = value.ids.map(
          (id) =>
            kind.options.find((option) => option.id === id) ?? {
              label: t('panelUnknownValue'),
              hue: 'gray' as const,
            },
        )
        return {
          text: names(chosen.map(({ label }) => ({ name: label }))),
          hue: chosen.length === 1 ? chosen[0]?.hue : undefined,
        }
      }
    }
  }
  function line(
    { id, occurredAt, actor }: RecordEvent,
    step: RecordStep,
    index: number,
  ): ActivityChange {
    const base = {
      kind: 'change',
      id: index === 0 ? id : id + '/' + index.toFixed(),
      icon: step.icon,
      actor: actorOf(actor),
      time: moment(new Date(occurredAt)),
    } as const
    if ('text' in step) return { ...base, text: t(step.text) }
    const { name, value } = step
    return {
      ...base,
      text: t('historyChanged', {
        field: 'field' in name ? name.field : t(name.part),
      }),
      // A formatted text is too long for a line.
      value:
        value && !isFormatted(value.type)
          ? {
              from: value.before && textFor(value.type, value.before),
              to: textFor(value.type, value.after),
            }
          : undefined,
    }
  }
  function actorOf({ id, name, kind }: RecordEvent['actor']) {
    // An application or a rule of the project did it.
    if (kind === 'application' || kind === 'system')
      return { kind: 'automation', name } as const
    return { kind: 'member', memberId: id, name } as const
  }
  // `undefined`: nothing that a reader of the feed needs.
  return (event: RecordEvent): ActivityChange | ActivityGroup | undefined => {
    const steps = stepsOf(event, detail, type)
    const changes = steps.map((step, index) => line(event, step, index))
    const [first] = changes
    if (!first || changes.length === 1) return first
    // What happened stands above the values that came with it.
    const named = steps[0] !== undefined && 'text' in steps[0]
    return {
      kind: 'group',
      id: event.id,
      actor: first.actor,
      time: first.time,
      text: named ? first.text : t('historyChanges', { count: changes.length }),
      changes: named ? changes.slice(1) : changes,
    }
  }
}
