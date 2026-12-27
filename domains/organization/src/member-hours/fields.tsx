import { currentDay, useLocale } from '@aster/i18n'
import { useMessages } from '@aster/i18n/member-hours'
import {
  ActionList,
  Button,
  DateField,
  Description,
  FormGroup,
  Select,
  Stack,
  formatCalendarDate,
  type ActionRow,
} from '@aster/ui'
import { useState } from 'react'
import { durationMinutes, durationText } from '../duration'
import { DurationField, useDateLabels } from '../time-fields'
import type { Snapshot } from './api'
import type { useHoursEditor } from './data'
import {
  available,
  periodLimit,
  periodMaximum,
  type HoursEdit,
  type Period,
  type Problem,
} from './form'

type Say = ReturnType<typeof useMessages>
type Props = {
  readonly form: HoursEdit
  readonly editor: ReturnType<typeof useHoursEditor>
}

function datesOf(t: Say, start: string, end: string) {
  return start === end ? start : t('timelineDateRange', { start, end })
}

function remaining(t: Say, minutes: number) {
  return minutes === 0
    ? t('hoursAway')
    : t('hoursRemaining', { hours: durationText(minutes) })
}

function calendarHours(t: Say, base: Snapshot) {
  return t('hoursFromCalendar', {
    hours: durationText(base.standardDailyMinutes),
  })
}

function SavedHours({ base }: { base: Snapshot }) {
  const t = useMessages()
  return (
    <FormGroup label={t('hoursCurrent')}>
      <Description>
        {base.dailyMinutes === undefined
          ? calendarHours(t, base)
          : t('hoursPersonal', { hours: durationText(base.dailyMinutes) })}
      </Description>
      <ActionList
        label={t('hoursPeriods')}
        empty={t('hoursNone')}
        rows={base.absences.map(({ startDate, endDate, minutes }) => ({
          id: startDate,
          name: datesOf(t, startDate, endDate),
          detail: remaining(t, minutes),
        }))}
      />
    </FormGroup>
  )
}

function issueOf(t: Say, problem: Problem | undefined, row: Period) {
  if (!problem || !('id' in problem) || problem.id !== row.id) return undefined
  switch (problem.reason) {
    case 'dates':
      return t(row.start ? 'dateInvalid' : 'hoursStart')
    case 'long':
      return t('hoursLong')
    case 'overlap':
      return t('hoursOverlap')
    case 'hours':
      return t('hoursCheckRemaining')
  }
}

function PeriodFields({ form, editor, row }: Props & { row: Period }) {
  const t = useMessages()
  const locale = useLocale()
  const [today] = useState(currentDay)
  const labels = useDateLabels()
  const { panel, pending, problem, update } = editor
  const error =
    problem?.reason === 'hours' ? undefined : issueOf(t, problem, row)
  return (
    <Stack className="gap-2">
      <DateField
        label={t('hoursDates')}
        placeholder={t('hoursChooseDates')}
        form={{ error }}
        allowClear
        single={false}
        start={row.start}
        end={row.end}
        focusRequest={panel?.field === 'dates' ? panel : undefined}
        formatRange={(start, end) => datesOf(t, start, end)}
        dates={{
          locale,
          today,
          labels,
          weekStartsOn: locale === 'zh-CN' ? 1 : 0,
          // This picker selects dates. Only the server resolves days off.
          calendar: { isNonWorking: () => false },
        }}
        onChange={(start, end) => {
          update({ ...row, start, end })
        }}
      />
      <DurationField
        label={t('hoursLeft')}
        value={row.hours}
        maximum={periodMaximum(form, row)}
        disabled={pending}
        focusRequest={panel?.field === 'hours' ? panel : undefined}
        onChange={(hours) => {
          update({ ...row, hours })
        }}
      />
    </Stack>
  )
}

function PeriodList({ form, editor }: Props) {
  const t = useMessages()
  const { panel, problem, pending, toggle, remove } = editor
  const daily = available(form)
  function periodRow(row: Period): ActionRow {
    const { id, start, end } = row
    const expanded = panel?.id === id
    const name = start
      ? datesOf(t, formatCalendarDate(start), formatCalendarDate(end ?? start))
      : t('hoursChooseDates')
    const minutes = durationMinutes(row.hours)
    const capped =
      daily !== undefined &&
      minutes !== undefined &&
      minutes > daily &&
      minutes <= periodMaximum(form, row)
    return {
      id: String(id),
      name,
      detail: minutes === undefined ? undefined : remaining(t, minutes),
      meta: capped ? t('hoursCap', { hours: durationText(daily) }) : undefined,
      actionLabel: t(expanded ? 'hoursCollapse' : 'hoursEdit'),
      actionAriaLabel: expanded
        ? t('hoursCollapseNamed', { name })
        : t('hoursEditNamed', { name }),
      actionExpanded: expanded,
      onAction: () => {
        toggle(id)
      },
      menu: pending
        ? undefined
        : {
            label: t('hoursMore', { name }),
            items: [
              {
                label: t('panelRemoveItem'),
                onSelect: () => {
                  remove(id)
                },
              },
            ],
          },
      error: expanded ? undefined : issueOf(t, problem, row),
      panel: expanded && <PeriodFields editor={editor} form={form} row={row} />,
    }
  }
  return (
    <FormGroup label={t('hoursPeriods')}>
      <Description>{t('hoursPeriodsHint')}</Description>
      <ActionList
        label={t('hoursPeriods')}
        rows={form.periods.map(periodRow)}
        empty={t('hoursNone')}
        footer={
          <Button
            size="sm"
            icon="Plus"
            disabled={pending || form.periods.length >= periodLimit}
            onClick={editor.add}
          >
            {t('hoursAdd')}
          </Button>
        }
      />
      {form.periods.length >= periodLimit && (
        <Description>{t('hoursLimit')}</Description>
      )}
    </FormGroup>
  )
}

function hourSources(t: Say, base: Snapshot) {
  return {
    calendar: { value: 'calendar', label: calendarHours(t, base) },
    own: { value: 'own', label: t('hoursOwn') },
  }
}

export function HoursFields({ editor, form }: Props) {
  const t = useMessages()
  const { change, pending, firstFocus, dailyFocus } = editor
  const { calendar, own } = hourSources(t, form.base)
  return (
    <>
      {form.review && <SavedHours base={form.base} />}
      <Select
        label={t('hoursSource')}
        options={[calendar, own]}
        value={form.inherit ? calendar.value : own.value}
        focusRequest={firstFocus}
        disabled={pending}
        onValueChange={(value) => {
          change({ inherit: value === calendar.value })
        }}
      />
      {!form.inherit && (
        <DurationField
          label={t('hoursDaily')}
          value={form.daily}
          minimum={1}
          disabled={pending}
          focusRequest={dailyFocus}
          onChange={(daily) => {
            change({ daily })
          }}
        />
      )}
      <PeriodList form={form} editor={editor} />
    </>
  )
}
