import {
  useAnswer,
  useKept,
  useOnScreen,
  useQueue,
  type Reading,
} from '@aster/platform'
import { useState } from 'react'
import type {
  CalendarRefusal,
  PreviewRequest,
  Published,
  RegionYear,
  WorkCalendarApi,
} from './api'
import {
  calendarDraft,
  calendarRequest,
  reviewCalendar,
  type CalendarDraft,
} from './form'

function reading(api: WorkCalendarApi): Reading<Published | null> {
  return {
    kind: 'preview',
    name: ['work-calendar'],
    staleTime: Infinity,
    read: api.current,
  }
}

export function useCalendar(api: WorkCalendarApi) {
  return useAnswer({ ...reading(api), select: (value) => value })
}

export function useRegions(api: WorkCalendarApi) {
  return useAnswer({
    kind: 'preview',
    name: ['holiday-calendars'],
    staleTime: 0,
    read: api.regions,
    select: (value) => value,
  })
}

export function useHolidays(api: WorkCalendarApi, source: RegionYear) {
  const { region, year, revision } = source
  return useAnswer({
    kind: 'preview',
    name: ['holiday-calendar', region, year, revision],
    staleTime: 0,
    read: (signal) => api.holidays(region, year, signal),
    select: (value) => value,
  })
}

export function useCalendarPreview(
  api: WorkCalendarApi,
  input: PreviewRequest,
) {
  return useAnswer({
    kind: 'preview',
    name: ['work-calendar-preview', input],
    staleTime: 0,
    read: (signal) => api.preview(input, signal),
    select: (value) => value,
  })
}

type Edit = {
  readonly base: Published
  readonly draft: CalendarDraft
  readonly review: boolean
}

export function useCalendarEditor(api: WorkCalendarApi, current: Published) {
  const kept = useKept(reading(api))
  const enqueue = useQueue()
  const here = useOnScreen()
  const [edit, setEdit] = useState<Edit>()
  const [pending, setPending] = useState(false)
  const [problem, setProblem] = useState<CalendarRefusal | 'reload'>()
  const [saved, setSaved] = useState(false)
  const form = edit ?? {
    base: current,
    draft: calendarDraft(current),
    review: false,
  }
  const { base, draft } = form
  const request = calendarRequest(base, draft)
  const blocked =
    request === undefined || !request.changed || problem === 'reload'

  function change(patch: Partial<CalendarDraft>) {
    if (pending) return
    setEdit({ ...form, draft: { ...draft, ...patch } })
    if (problem !== 'reload') setProblem(undefined)
    setSaved(false)
  }

  async function reload() {
    if (!here()) return
    setPending(true)
    const latest = await kept.read()
    if (!here()) return
    if (latest) {
      setEdit({
        base: latest,
        draft: reviewCalendar(base, draft, latest),
        review: true,
      })
      setProblem(undefined)
    } else setProblem('reload')
    setPending(false)
  }

  async function save() {
    if (pending || blocked || !here()) return
    setProblem(undefined)
    setPending(true)
    const result = await enqueue(async () => {
      if (!here()) return 'failed' as const
      return api.update(request.body)
    })
    if (!here()) return
    if (result === 'stale') {
      await reload()
      return
    }
    setPending(false)
    if (result === 'forbidden') kept.change(() => null)
    else if (typeof result === 'string') setProblem(result)
    else {
      kept.change(() => result)
      setEdit(undefined)
      setSaved(true)
    }
  }

  return {
    form,
    request,
    pending,
    problem,
    saved,
    blocked,
    change,
    reload,
    save,
  }
}
