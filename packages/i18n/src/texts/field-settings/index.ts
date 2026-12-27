import type { Plain } from '../../catalog'
import { createLaterMessages } from '../../later'
import type * as shared from '../shared'
import type en from './en.json'

export type Variables = {
  colorOf: { name: string }
  colorCurrent: { name: string; color: string }
  numberUnitError: { most: number }
  numberCurrent: { value: string }
  numberPreview: { value: string }
  flowTipCurrent: { tip: string }
}
export type Message = shared.Message | Plain<keyof typeof en, Variables>
export const useMessages = createLaterMessages<
  Message,
  shared.Variables & Variables
>('field-settings')
