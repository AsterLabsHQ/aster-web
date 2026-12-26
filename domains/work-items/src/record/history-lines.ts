import { type useMomentTexts } from '@aster/i18n'
import { useMessages } from '@aster/i18n/work-items'
import type {
  ActivityChange,
  ActivityGroup,
  ActivityValue,
  CalendarDate,
} from '@aster/ui'
import {
  kindOf,
  useDisplayText,
  useFieldReading,
  type FieldDisplay,
} from '../fields'
import type { WorkItemFieldType, WorkItemPeople, WorkItemValue } from '../types'
import type { RecordDetail, RecordEvent, RecordType } from './api'
import { stepsOf, type RecordStep } from './history'

// Several options have no color in common.
function hueOf(display: FieldDisplay) {
  if (display.kind === 'flag') return display.choice.hue
  return display.kind === 'options' && display.options.length === 1
    ? display.options[0]?.hue
    : undefined
}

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
  const reading = {
    ...useFieldReading(today, people),
    // An option can be gone from the type since then.
    gone: t('panelUnknownValue'),
  }
  const textFor = useDisplayText()
  function valueFor(
    type: WorkItemFieldType,
    value: WorkItemValue | undefined,
  ): ActivityValue {
    const display = kindOf(type).display(value, reading)
    if (!display) return { text: t('historyEmpty') }
    return { text: textFor(display), hue: hueOf(display) }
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
        value && kindOf(value.type).place !== 'section'
          ? {
              from: value.before && valueFor(value.type, value.before),
              to: valueFor(value.type, value.after),
            }
          : undefined,
    }
  }
  function actorOf({ id, name, kind }: RecordEvent['actor']) {
    // An application or a rule of the project did it.
    if (kind === 'application' || kind === 'system')
      return { kind: 'automation', name } as const
    if (people.find(id)?.agent === true) return { kind: 'agent', name } as const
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
