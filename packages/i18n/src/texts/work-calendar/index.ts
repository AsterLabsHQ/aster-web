import type { Plain } from '../../catalog'
import { createLaterMessages } from '../../later'
import type * as shared from '../shared'
import type en from './en.json'

export type Variables = {
  workCurrentDays: { days: string }
  workCurrentHours: { standard: string; limit: string }
  workCurrentRegion: { region: string }
  workCurrentRule: { position: number; name: string }
  workRegionArea: { name: string; region: string }
  workRuleName: { date: string; status: string }
  workRuleRepeats: { name: string; count: number }
  workRuleEnds: { repeating: string; end: string }
  workRuleEditNamed: { name: string }
  workRuleRemove: { name: string }
  workMissingYear: { year: string }
}

export type Message = shared.Message | Plain<keyof typeof en, Variables>
export const useMessages = createLaterMessages<
  Message,
  shared.Variables & Variables
>('organization')
