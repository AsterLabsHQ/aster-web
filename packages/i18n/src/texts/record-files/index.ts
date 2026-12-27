import type { Plain } from '../../catalog'
import { createLaterMessages } from '../../later'
import type * as shared from '../shared'
import type en from './en.json'

// The values that a text takes.
export type Variables = {
  importStep: { step: number; name: string }
  importTarget: { name: string }
  importRow: { row: number }
  importCell: { row: number; column: string }
  importApply: { count: number }
  importCreatable: { count: number }
  importUpdatable: { count: number }
  importProblems: { count: number }
  importProgress: { count: number; done: number }
  importCreated: { count: number }
  importUpdated: { count: number }
  importUnchanged: { count: number }
  importSkipped: { count: number }
  importFailures: { count: number }
  exportAllCount: { count: number }
  exportSelectedCount: { count: number }
  exportRows: { count: number }
  exportProgress: { count: number; written: number }
  exportExpires: { date: string }
  exportRemove: { name: string }
}

export type Message = shared.Message | Plain<keyof typeof en, Variables>

export const useMessages = createLaterMessages<
  Message,
  shared.Variables & Variables
>('record-files')
