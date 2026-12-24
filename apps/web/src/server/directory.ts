import { directoryRefusal, type DirectoryApi } from '@aster/identity/directory'
import { copyText } from '@aster/platform/browser'
import { HttpError } from '@aster/transport'
import { connectDirectory } from '@aster/transport/directory'
import { settle, type Server } from './guard'

export function openDirectory({
  token,
  guard,
  checkRights,
}: Server): DirectoryApi {
  const api = connectDirectory(token)
  const settled = settle(guard, (error) =>
    error instanceof HttpError
      ? directoryRefusal(error.status, error.code)
      : 'failed',
  )
  async function change<Value>(answer: Promise<Value>) {
    const result = await settled(answer)
    // Somebody took the rights away since the page opened.
    if (result === 'forbidden') await checkRights()
    return result
  }
  return {
    list: async (signal) => {
      try {
        return await guard(api.listTenantMembers(signal))
      } catch (error) {
        if (!(error instanceof HttpError) || error.status !== 403) throw error
        // The person was an administrator when the page opened. The entry goes too.
        await checkRights()
        return null
      }
    },
    create: ({ name, login }) =>
      change(api.createTenantMember({ kind: 'human', name, login })),
    setActive: (memberId, active) =>
      change(api.setTenantMemberActive(memberId, { active })),
    setRole: async (memberId, role) => {
      const result = await change(api.setTenantMemberRole(memberId, { role }))
      // Owners can take their own rights away.
      if (typeof result !== 'string' && role === 'member') await checkRights()
      return result
    },
    setLogin: (memberId, login) =>
      change(api.setTenantMemberLogin(memberId, { login })),
    issuePasswordSetup: (memberId) => change(api.issuePasswordSetup(memberId)),
    copy: copyText,
  }
}
