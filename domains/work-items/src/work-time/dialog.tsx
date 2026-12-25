import { currentDay, useLocale } from '@aster/i18n'
import { useMessages } from '@aster/i18n/work-items'
import { useOnScreen } from '@aster/platform'
import {
  DateField,
  FormDialog,
  Input,
  Textarea,
  formatCalendarDate,
  isWeekend,
  parseCalendarDate,
  type CalendarDate,
  type FormDialogProps,
} from '@aster/ui'
import { useState } from 'react'
import { useDateLabels } from '../dates'
import type {
  NewWorkTimeEntry,
  UpdatedWorkTimeEntry,
  WorkTimeEntry,
  WorkTimeRefusal,
} from './api'
import {
  hoursInputOf,
  maxDescriptionLength,
  parseHoursToMinutes,
} from './duration'
import { refusalText } from './texts'
import type { UpdateOutcome } from './use-work-time'

type Field = 'date' | 'hours' | 'description'

export function WorkTimeDialog({
  entry,
  open,
  returnFocus,
  newKey,
  onCreate,
  onUpdate,
  onSaved,
  onRefused,
  onClose,
  onClosed,
}: {
  readonly entry?: WorkTimeEntry | undefined
  readonly newKey: () => string
  readonly onCreate: (
    key: string,
    input: NewWorkTimeEntry,
  ) => Promise<WorkTimeEntry | WorkTimeRefusal>
  readonly onUpdate: (
    entryId: string,
    input: UpdatedWorkTimeEntry,
  ) => Promise<UpdateOutcome>
  readonly onSaved: () => void
  readonly onRefused: (refusal: WorkTimeRefusal) => void
  readonly onClose: () => void
} & Pick<FormDialogProps, 'open' | 'onClosed' | 'returnFocus'>) {
  const t = useMessages()
  const locale = useLocale()
  const dates = useDateLabels(locale)
  const isOnScreen = useOnScreen()
  const [today] = useState(currentDay)
  const [date, setDate] = useState<CalendarDate | undefined>(() =>
    entry ? parseCalendarDate(entry.workDate) : today,
  )
  const [hoursText, setHoursText] = useState(() =>
    entry ? hoursInputOf(entry.minutes) : '',
  )
  const [description, setDescription] = useState(() => entry?.description ?? '')
  const [revision, setRevision] = useState(() => entry?.revision ?? 0)
  const [checked, setChecked] = useState(false)
  const [pending, setPending] = useState(false)
  const [refusal, setRefusal] = useState<WorkTimeRefusal | 'moved'>()
  const [focus, setFocus] = useState<{ readonly field: Field }>()
  // The same payload keeps its key, so retrying never creates two entries.
  const [sent, setSent] = useState<{
    readonly item: string
    readonly key: string
  }>()

  const parsedMinutes = parseHoursToMinutes(hoursText)
  const dateMissing = date === undefined
  const hoursInvalid = parsedMinutes === undefined
  const descTooLong = description.length > maxDescriptionLength

  const dateError =
    checked && dateMissing ? t('workTimeDateRequired') : undefined
  const hoursError =
    refusal === 'dailyLimit'
      ? refusalText(t, refusal)
      : checked && hoursInvalid
        ? t('workTimeHoursInvalid')
        : undefined
  const descError =
    checked && descTooLong
      ? t('textMost', { most: maxDescriptionLength })
      : undefined
  const formError =
    refusal !== undefined && refusal !== 'dailyLimit'
      ? refusalText(t, refusal)
      : undefined

  async function submit() {
    if (pending) return
    setChecked(true)
    setRefusal(undefined)
    if (dateMissing) {
      setFocus({ field: 'date' })
      return
    }
    if (hoursInvalid) {
      setFocus({ field: 'hours' })
      return
    }
    if (descTooLong) {
      setFocus({ field: 'description' })
      return
    }
    const keptDescription = description.trim() === '' ? undefined : description
    const payload: NewWorkTimeEntry = {
      workDate: formatCalendarDate(date),
      minutes: parsedMinutes,
      ...(keptDescription !== undefined && { description: keptDescription }),
    }
    setPending(true)
    if (entry === undefined) {
      const content = JSON.stringify(payload)
      const key = sent?.item === content ? sent.key : newKey()
      setSent({ item: content, key })
      const result = await onCreate(key, payload)
      if (!isOnScreen()) return
      if (typeof result === 'string') {
        setPending(false)
        setChecked(false)
        setRefusal(result)
        onRefused(result)
        if (result === 'dailyLimit') setFocus({ field: 'hours' })
        return
      }
      onSaved()
      onClose()
      return
    }
    const result = await onUpdate(entry.id, { ...payload, revision })
    if (!isOnScreen()) return
    if ('refusal' in result) {
      setPending(false)
      setChecked(false)
      const { latest } = result
      // Without its latest version the entry can't be saved from here.
      setRefusal(
        result.refusal === 'stale' && latest === undefined
          ? 'moved'
          : result.refusal,
      )
      onRefused(result.refusal)
      if (result.refusal === 'dailyLimit') setFocus({ field: 'hours' })
      if (latest !== undefined) setRevision(latest.revision)
      return
    }
    onSaved()
    onClose()
  }

  const editing = entry !== undefined
  return (
    <FormDialog
      open={open}
      onOpenChange={onClose}
      onClosed={onClosed}
      returnFocus={returnFocus}
      title={t(editing ? 'workTimeEditTitle' : 'workTimeLog')}
      description={t(editing ? 'workTimeEditDetail' : 'workTimeLogDetail')}
      submitLabel={t(editing ? 'composerSave' : 'workTimeLogSubmit')}
      cancelLabel={t('stepCancel')}
      pending={pending ? t('memberSaving') : undefined}
      error={formError}
      onSubmit={() => {
        void submit()
      }}
    >
      <DateField
        label={t('workTimeDate')}
        allowClear={false}
        form={{ error: dateError }}
        focusRequest={focus?.field === 'date' ? focus : undefined}
        single
        placeholder={t('datePlaceholder')}
        formatRange={(from) => from}
        dates={{ ...dates, today, calendar: { isNonWorking: isWeekend } }}
        start={date}
        end={undefined}
        onChange={(from) => {
          setDate(from)
          if (refusal === 'dailyLimit') setRefusal(undefined)
        }}
      />
      <Input
        label={t('workTimeHoursLabel')}
        value={hoursText}
        onChange={(next) => {
          setHoursText(next)
          if (refusal === 'dailyLimit') setRefusal(undefined)
        }}
        error={hoursError}
        focusRequest={focus?.field === 'hours' ? focus : undefined}
      />
      <Textarea
        label={t('stepOptional', { field: t('workTimeDescription') })}
        value={description}
        onValueChange={setDescription}
        error={descError}
        focusRequest={focus?.field === 'description' ? focus : undefined}
      />
    </FormDialog>
  )
}
