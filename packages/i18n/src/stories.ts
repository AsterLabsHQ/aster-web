// The texts of the examples. Only Storybook loads them.
import { createCatalog, type Plain } from './catalog'
import en from './en.json'
import type { Message as ProductMessage, Variables } from './index'
import storiesEn from './stories/en.json'
import storiesZh from './stories/zh-CN.json'
import zh from './zh-CN.json'

const texts = { en: storiesEn, 'zh-CN': storiesZh }

type StoryVariables = {
  activityChanges: { count: number }
  activityMinutesAgo: { count: number }
  activityHoursAgo: { count: number }
  activityDaysAgo: { count: number }
  activityScaleText: { id: number }
  activityScaleFull: { minutes: string }
  runExample: { version: number }
  runOrigin: { count: number }
  runStep: { count: number; total: number }
  runFolded: { count: number }
  runBatch: { id: number }
  runTime: { minutes: string; seconds: string }
  runRead: { id: number }
  runFound: { id: number }
  runMissing: { id: number }
  runDetails: { id: number }
  runRaw: { data: string }
  shellUnread: { count: number }
  shellViewActions: { name: string }
  shellSaved: { name: string }
  boardMember: { id: string }
  flowStage: { number: number }
  flowLate: { count: number }
  flowProgress: { count: number; total: number }
  flowRequests: { count: number }
  boardNotMoved: { record: string }
  boardManyNotMoved: { count: number }
  toastMoved: { id: string }
  toastRestored: { total: number }
  bulkIds: { action: string; ids: string }
  bulkExcept: { action: string; ids: string }
  bulkHidden: { count: number; hidden: number }
  gridRecord: { id: string }
  gridUnique: { title: string; record: string }
  gridOpened: { title: string }
  gridHours: { count: number }
  gridDate: { day: number }
  gridDates: { start: number; end: number }
  gridSprint: { number: number }
  foundationPanel: { section: string; theme: string; density: string }
  foundationRole: { role: string }
  foundationValue: { value: string; source: string }
  foundationUtility: { utility: string }
  foundationGlyph: { glyph: string }
  avatarParticipants: { names: string }
  avatarOverflowText: { count: number }
  tabCount: { count: number }
  badgeInboxCount: { count: number }
  badgeTasksCount: { count: number }
  metricFilterActive: { label: string }
  metricPercent: { value: number }
  buttonLastAction: { action: string }
  menuSelected: { item: string }
  timelinePersonIndexed: { name: string; index: number }
  timelineStatScheduled: { count: number }
  timelineStatEstimate: { hours: number }
  timelineStatUnscheduled: { count: number }
  timelineBarDescription: { type: string; node: string; count: string }
  timelineBarDescriptionDimmed: { type: string; node: string; count: string }
  timelineLinkCount: { count: number }
  timelineMilestoneName: { title: string; date: string }
  timelineMoves: { count: number }
  timelineFollows: { title: string }
  timelineLinkDraft: { from: string; to: string; kind: string }
  timelineLinkSource: { title: string }
}
export type Message =
  ProductMessage | Plain<keyof typeof texts.en, StoryVariables>

export const { LocaleProvider, useMessages } = createCatalog<
  Message,
  Variables & StoryVariables
>({ en: { ...en, ...texts.en }, 'zh-CN': { ...zh, ...texts['zh-CN'] } })
