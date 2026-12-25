import { formatCalendarDate, parseDateRange } from '@aster/ui'
import {
  assertValidMaxLength,
  canClear,
  checkValue,
  keyOf,
  sameValue,
} from './write'
import type {
  GridColumnEdit,
  GridDatesConfig,
  GridDateRangeEdit,
  GridPerson,
} from './types'
import type {
  TextFields,
  PickerFields,
  DateFields,
  ActiveSession,
  GridEditSnapshot,
} from './edit-session'

export function limitText(
  value: string,
  maxLength: number | undefined,
): string {
  if (maxLength === undefined || value.length <= maxLength) return value
  const boundary = value.codePointAt(maxLength - 1)
  return value.slice(
    0,
    boundary !== undefined && boundary > 0xffff ? maxLength - 1 : maxLength,
  )
}

export function readValue<Row>(
  edit: GridColumnEdit<Row>,
  row: Row,
  typedKey?: string,
): TextFields | PickerFields | DateFields {
  const query = typedKey ?? ''
  switch (edit.kind) {
    case 'dateRange': {
      const previous = edit.value(row)
      return {
        kind: 'dateRange',
        previous,
        draft: previous,
        startText: previous.start ? formatCalendarDate(previous.start) : '',
        endText: previous.end ? formatCalendarDate(previous.end) : '',
      }
    }
    case 'text': {
      assertValidMaxLength(edit.maxLength)
      const previous = edit.value(row)
      return {
        kind: 'text',
        previous,
        draft:
          typedKey === undefined
            ? previous
            : limitText(typedKey, edit.maxLength),
        maxLength: edit.maxLength,
        placeholder: edit.placeholder,
        composing: false,
      }
    }
    case 'options': {
      if (edit.multiple === true) {
        const previous = edit.value(row)
        return { kind: 'options-multiple', previous, draft: previous, query }
      }
      const previous = edit.value(row)
      return { kind: 'options-single', previous, draft: previous, query }
    }
    case 'person': {
      if (edit.multiple === true) {
        const previous = edit.value(row)
        return { kind: 'person-multiple', previous, draft: previous, query }
      }
      const previous = edit.value(row)
      return { kind: 'person-single', previous, draft: previous, query }
    }
  }
}

export function dateDraft<Row>(
  text: Pick<DateFields, 'startText' | 'endText'>,
  edit: GridDateRangeEdit<Row>,
  dates: GridDatesConfig | undefined,
) {
  if (!dates) throw new Error('GRID_DATES_CONFIG')
  const { start, end, error } = parseDateRange(
    text.startText,
    text.endText,
    dates.labels,
  )
  const draft = { start, end }
  return {
    draft,
    error:
      error ??
      (!start && !end && !canClear(edit)
        ? dates.labels.invalidDateText
        : checkValue(edit, draft, draft)?.message),
  }
}

export function validate<Row>(
  value: TextFields | PickerFields | DateFields,
  edit: GridColumnEdit<Row>,
  dates?: GridDatesConfig,
): string | undefined {
  if (value.kind === 'dateRange' && edit.kind === 'dateRange')
    return dateDraft(value, edit, dates).error
  return checkValue(edit, value.draft, value.previous)?.message
}

export function isDirty(session: ActiveSession) {
  if (
    session.kind === 'dateRange' &&
    ((session.startText !== '' && session.draft.start === undefined) ||
      (session.endText !== '' && session.draft.end === undefined))
  )
    return true
  return !sameValue(session.draft, session.previous)
}

export function validateSessionDraft<Row>(
  session: ActiveSession,
  snapshot: GridEditSnapshot<Row>,
): string | undefined {
  const column = snapshot.columns.find((c) => c.id === session.columnId)
  if (column?.edit !== undefined)
    return validate(session, column.edit, snapshot.dates)
  return session.error
}

export function toggle<T extends string | GridPerson>(
  items: readonly T[],
  item: T,
): readonly T[] {
  const rest = items.filter((candidate) => keyOf(candidate) !== keyOf(item))
  return rest.length === items.length ? [...items, item] : rest
}
