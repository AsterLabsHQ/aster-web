import type { Plain } from '../../catalog'
import { createLaterMessages } from '../../later'
import type * as events from '../automation-events'
import type * as shared from '../shared'
import type en from './en.json'
export type Variables = {
  autoZonedTime: { time: string; zone: string }
  autoScheduledFor: { time: string }
  autoEnteredAt: { time: string }
  autoFilterDate: { date: string }
  autoTrialSource: { name: string }
  autoOpenNamed: { name: string }
  autoMore: { name: string }
  autoEnable: { name: string }
  autoRemove: { name: string }
  autoEdit: { name: string }
  autoStep: { position: number; action: string }
  autoCurrent: { name: string; summary: string }
  autoRunsOf: { name: string }
  autoLast: { date: string; status: string }
  autoVersion: { revision: number; summary: string }
  autoAssignedCount: { count: number }
  autoExcluded: { count: number }
  autoRecipientCount: { count: number }
  autoItemName: { code: string; title: string }
  autoEventAt: { event: string; time: string }
  lineClearField: { field: string }
  lineSetField: { field: string }
  lineMoveTo: { status: string }
  lineAssignRole: { role: string }
  lineChannelNamed: { name: string }
  thenWebhook: { name: string }
  thenFeishu: { name: string }
  lineMakeType: { type: string }
  lineThen: { before: string; next: string }
  lineRule: { when: string; steps: string }
  daysPick: { date: string }
  notifyListField: { number: number }
  notifyRemoveField: { number: number }
  valueClear: { name: string }
  valueRemove: { name: string }
  valueMemberLimit: { count: number }
  compareRow: { position: number }
  compareRemove: { position: number }
}
export type AutomationVariables = Variables & events.Variables
export type Message = events.Message | Plain<keyof typeof en, Variables>
export const useMessages = createLaterMessages<
  Message,
  shared.Variables & AutomationVariables
>('automation')
