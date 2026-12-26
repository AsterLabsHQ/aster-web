import { useMessages } from '@aster/i18n/work-items'
import type { CalendarDate } from '@aster/ui'
import type { IconName } from '@aster/ui/icons'
import { useDateTexts } from '../dates'
import { toPerson, useNames, usePersonOf } from '../people'
import type {
  WorkItemField,
  WorkItemFieldType,
  WorkItemPeople,
  WorkItemSchema,
} from '../types'
import { sameValue, type FieldValues } from '../values'
import { datesKind } from './dates'
import { filesKind } from './files'
import { flagKind } from './flag'
import type { FieldDisplay, FieldKind, FieldReading } from './kind'
import { numberKind } from './number'
import { optionsKind } from './options'
import { personKind } from './person'
import { tagsKind } from './tags'
import { textKind } from './text'

export type { EditorPage, FieldDisplay, FieldKind } from './kind'
export { ChoiceEditor } from './choices'
export { toTag } from './tags'

// The only place that tells the kinds of fields apart. The rest of the app asks the kind.
export function kindOf(type: WorkItemFieldType): FieldKind {
  switch (type.kind) {
    case 'text':
      return textKind(type)
    case 'number':
      return numberKind(type)
    case 'options':
      return optionsKind(type)
    case 'tags':
      return tagsKind()
    case 'person':
      return personKind(type)
    case 'date':
    case 'dateRange':
      return datesKind(type)
    case 'flag':
      return flagKind()
    case 'files':
      return filesKind()
  }
}

export function fieldOf({ fields }: WorkItemSchema, id: string | undefined) {
  return fields.find((field) => field.id === id)
}

export function fieldIcon(
  { id, type }: WorkItemField,
  { priority }: WorkItemSchema['roles'],
): IconName {
  return id === priority ? 'Flag' : kindOf(type).icon
}

export function useFieldReading(
  today: CalendarDate,
  people: WorkItemPeople,
): FieldReading {
  const t = useMessages()
  const dates = useDateTexts(today)
  const personOf = usePersonOf(people)
  return { t, people, dates, personOf }
}

// What a value shows, as words in a line.
export function useDisplayText() {
  const names = useNames()
  return (display: FieldDisplay): string => {
    switch (display.kind) {
      case 'text':
      case 'number':
      case 'date':
        return display.text
      case 'link':
        return display.href
      case 'flag':
        return display.choice.label
      case 'options':
        return names(display.options.map(({ label }) => ({ name: label })))
      case 'words':
        return names(display.words.map((name) => ({ name })))
      case 'people':
        return names(display.people.map(toPerson))
    }
  }
}

// What a person really changed. The rest may have changed on the server meanwhile.
export function changedValues(
  fields: readonly WorkItemField[],
  before: FieldValues,
  edits: FieldValues,
) {
  return new Map(
    fields.flatMap(({ id, type }) => {
      if (!edits.has(id)) return []
      const value = kindOf(type).tidy(edits.get(id))
      return sameValue(value, before.get(id)) ? [] : [[id, value] as const]
    }),
  )
}
