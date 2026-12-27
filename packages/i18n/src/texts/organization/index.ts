import type { Plain } from '../../catalog'
import { createLaterMessages } from '../../later'
import type * as shared from '../shared'
import type en from './en.json'

export type Variables = { orgDurationRange: { min: string; max: string } }
export type Message = shared.Message | Plain<keyof typeof en, Variables>
export const useMessages = createLaterMessages<
  Message,
  shared.Variables & Variables
>('organization')
