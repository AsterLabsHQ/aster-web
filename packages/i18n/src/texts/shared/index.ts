import type { Plain } from '../../catalog'
import type start from '../../start/en.json'
import type en from './en.json'

// The values that a text takes.
export type Variables = {
  createDone: { item: string }
  reorderMove: { name: string }
  reorderPosition: { name: string; position: number; total: number }
  settingsOf: { name: string }
  textMost: { most: number }
  gridMore: { count: number }
  gridMoreLabel: { count: number }
  avatarOverflow: { count: number }
  memberNotAdded: { name: string; reason: string }
  memberRoleOf: { name: string }
  badgeCount: { count: number }
  badgeOverflow: { count: number }
  timelineLinkSummary: { value: string; summary: string }
  timelineDateRange: { start: string; end: string }
}

// The texts that more than one part of the app uses.
export type Message = Plain<keyof typeof start | keyof typeof en, Variables>
