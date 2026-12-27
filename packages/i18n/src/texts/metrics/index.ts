import type { Plain } from '../../catalog'
import { createLaterMessages } from '../../later'
import type * as shared from '../shared'
import type en from './en.json'

export type Variables = {
  mbBoards: { project: string }
  mbChartMenu: { name: string }
  mbSavedFirst: { name: string }
  mbDeleteChanged: { name: string }
  mbMeasure: { position: number }
  mcScope: { project: string }
  mcOf: { measure: string; field: string }
  mcRemove: { name: string }
  mcWeekOf: { day: string }
  mcQuarterOf: { year: string; quarter: number }
}
export type Message = shared.Message | Plain<keyof typeof en, Variables>
export const useMessages = createLaterMessages<
  Message,
  shared.Variables & Variables
>('metrics')
