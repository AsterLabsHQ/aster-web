import type { Plain } from '../../catalog'
import { createLaterMessages } from '../../later'
import type * as shared from '../shared'
import type en from './en.json'
export type Variables = {
  planDayNumber: { day: number }
  planFilter: { position: number }
  planRemoveFilter: { position: number }
  planEachDay: { count: number }
  planEachWeek: { count: number; day: string }
  planEachMonth: { count: number; day: number }
  planEachLast: { count: number }
  planAt: { plan: string; time: string; zone: string }
  planMatching: { plan: string; type: string }
  planAfterMinutes: { count: number; target: string }
  planDueFor: { node: string }
  planStartFor: { node: string }
  planOn: { date: string }
  planBefore: { count: number; date: string }
  planAfter: { count: number; date: string }
  planRepeatAfter: { first: string; count: number }
  lineCreated: { type: string }
  lineImported: { type: string }
  lineUpdated: { type: string }
  lineField: { field: string; type: string }
  lineStatus: { type: string }
  lineStatusTo: { type: string; status: string }
  lineAssignees: { type: string }
  lineActivated: { node: string; type: string }
  lineCompleted: { node: string; type: string }
  compareMost: { count: number }
}
export type Message = shared.Message | Plain<keyof typeof en, Variables>
export const useMessages = createLaterMessages<
  Message,
  shared.Variables & Variables
>('automation')

export type Text = ReturnType<typeof useMessages>
