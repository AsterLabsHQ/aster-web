import { createLaterMessages } from '../../later'
import type * as shared from '../shared'
import type en from './en.json'

export type Message = keyof typeof en
export const useMessages = createLaterMessages<Message, shared.Variables>(
  'organization',
)
