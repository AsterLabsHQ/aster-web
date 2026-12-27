import type { MemberHoursApi } from '@aster/organization/member-hours'
import { HttpError } from '@aster/transport'
import { connectDirectory } from '@aster/transport/directory'
import { connectMemberHours } from '@aster/transport/member-hours'
import { connectWorkCalendar } from '@aster/transport/work-calendar'
import type { Api } from '../composition'
import { reportError } from '../policy'
import { hoursRefusal } from './hours-refusal'
import { organizationCalls } from './organization'

export function openMemberHours(
  { server }: Pick<Api, 'server'>,
  onLost: () => void,
  onSaved: () => void,
): MemberHoursApi {
  const directory = connectDirectory(server.token)
  const calendar = connectWorkCalendar(server.token)
  const hours = connectMemberHours(server.token)
  const { read, write } = organizationCalls(server, onLost, hoursRefusal)
  // A missing member can also mean the caller lost the organization role.
  function checkRights() {
    void server.checkRights().catch(reportError)
  }
  return {
    members: async (signal) => {
      const members = await read(directory.listTenantMembers(signal))
      return members
        ? members
            .filter((member) => member.active)
            .map(({ id, name, kind }) => ({ id, name, kind }))
        : null
    },
    read: async (id, signal) => {
      try {
        const [member, defaults] = await Promise.all([
          read(hours.getMemberWorkTime(id, signal)),
          read(calendar.getTenantWorkCalendar(signal)),
        ])
        if (!member || !defaults) return null
        if (defaults.canEdit === false) {
          if (!signal.aborted) {
            onLost()
            checkRights()
          }
          return null
        }
        return {
          ...member,
          standardDailyMinutes: defaults.standardDailyMinutes,
        }
      } catch (error) {
        if (
          !(error instanceof HttpError) ||
          hoursRefusal(error.status, error.code) !== 'gone'
        )
          throw error
        if (!signal.aborted) checkRights()
        return null
      }
    },
    replace: async (id, body) => {
      const result = await write(hours.replaceMemberWorkTime(id, body))
      if (result === 'gone') checkRights()
      if (typeof result !== 'string') onSaved()
      return result
    },
  }
}
