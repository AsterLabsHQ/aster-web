import type { Plain } from '../../catalog'
import { createLaterMessages } from '../../later'
import type * as shared from '../shared'
import type en from './en.json'
export type Variables = {
  bulkRunning: { action: string }
  bulkRemove: { name: string }
  bulkSubmit: { count: number }
  bulkSelect: { name: string }
  bulkFieldError: { field: string; reason: string }
  bulkNodeConfirm: { node: string }
  bulkNodeReturn: { node: string; target: string }
  bulkFlowGroup: { type: string; number: string }
  jobItem: { number: number }
  bulkPosition: { position: number; name: string }
  bulkValue: { field: string; value: string }
  bulkFlowMissing: { fields: string }
  bulkFlowLongReason: { count: number }
  jobProgress: { done: number; count: number }
  jobOutcome: { count: number; refused: number }
  jobUntried: { count: number }
  jobRefused: { count: number }
  jobMissing: { count: number }
  bulkCount: { count: number }
  bulkChange: { count: number }
  bulkStay: { count: number }
  bulkDeleteQuestion: { count: number }
  bulkSaved: { count: number }
  bulkFlowItems: { count: number }
}
export type Message = shared.Message | Plain<keyof typeof en, Variables>
export const useMessages = createLaterMessages<
  Message,
  shared.Variables & Variables
>('bulk')
