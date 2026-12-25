import { createMessages, type Plain } from '../../catalog'
import type * as shared from '../shared'
import type en from './en.json'

// The values that a text takes.
export type Variables = {
  searchCount: { count: number }
}

export type Message = shared.Message | Plain<keyof typeof en, Variables>

export const useMessages = createMessages<
  Message,
  shared.Variables & Variables
>()
