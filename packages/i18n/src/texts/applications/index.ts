import type { Plain } from '../../catalog'
import { createLaterMessages } from '../../later'
import type * as shared from '../shared'
import type en from './en.json'

export type Variables = {
  appProjectCount: { count: number }
  appMore: { name: string }
  appFinish: { name: string }
  appSaveSecret: { name: string }
  appRotateQuestion: { name: string }
  appUninstallQuestion: { name: string }
  appUninstallWarning: { name: string }
  appProjects: { name: string }
  appProjectInSpace: { space: string; name: string }
  appEditProject: { name: string }
  appRemove: { name: string }
  appRemoveQuestion: { name: string }
  appAccessChanged: { role: string }
}

export type Message = shared.Message | Plain<keyof typeof en, Variables>

export const useMessages = createLaterMessages<
  Message,
  shared.Variables & Variables
>('organization')
