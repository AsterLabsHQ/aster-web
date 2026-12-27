import type { WorkCalendarApi } from '@aster/organization/work-calendar'
import { HttpError } from '@aster/transport'
import { connectWorkCalendar } from '@aster/transport/work-calendar'
import type { Api } from '../composition'
import { reportError } from '../policy'
import { calendarRefusal } from './calendar-refusal'
import { organizationCalls } from './organization'

export function openWorkCalendar(
  { server }: Pick<Api, 'server'>,
  onLost: () => void,
  onSaved: () => void,
): WorkCalendarApi {
  const api = connectWorkCalendar(server.token)
  const { read, write } = organizationCalls(server, onLost, calendarRefusal)
  return {
    current: async (signal) => {
      const calendar = await read(api.getTenantWorkCalendar(signal))
      if (calendar?.canEdit === false && !signal.aborted) {
        onLost()
        void server.checkRights().catch(reportError)
      }
      return calendar
    },
    regions: (signal) => read(api.listHolidayCalendars(signal)),
    holidays: async (region, year, signal) => {
      try {
        return await read(api.getHolidayCalendar(region, year, signal))
      } catch (error) {
        if (
          error instanceof HttpError &&
          error.status === 404 &&
          error.code === 'holiday_calendar_not_found'
        )
          return 'gone'
        throw error
      }
    },
    preview: async (input, signal) => {
      try {
        return await read(api.previewTenantWorkCalendar(input, signal))
      } catch (error) {
        if (
          error instanceof HttpError &&
          calendarRefusal(error.status, error.code) === 'invalid'
        )
          return 'invalid'
        throw error
      }
    },
    update: async (input) => {
      const result = await write(api.updateTenantWorkCalendar(input))
      if (typeof result !== 'string') onSaved()
      return result
    },
  }
}
