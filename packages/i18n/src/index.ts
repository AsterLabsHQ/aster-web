import { createInstance } from 'i18next'
import { createElement, type ReactNode } from 'react'
import { I18nextProvider, useTranslation } from 'react-i18next'
import en from './en.json'
import zh from './zh-CN.json'

const resources = { en: { translation: en }, 'zh-CN': { translation: zh } }
type Locale = keyof typeof resources
type Variables = {
  itemsChanged: { count: number }
  itemsHours: { hours: string }
  activityLatest: { count: number }
  composerBytesLeft: { count: number }
  composerBytesOver: { count: number }
  composerAgentNote: { names: string }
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
  boardShowMore: { count: number }
  flowAfter: { names: string }
  flowStage: { number: number }
  flowLate: { count: number }
  flowProgress: { count: number; total: number }
  flowRequests: { count: number }
  boardMoved: { record: string; column: string }
  boardMovedLane: { record: string; lane: string }
  boardMovedBoth: { record: string; column: string; lane: string }
  boardSorted: { fields: string }
  boardNotMoved: { record: string }
  boardManyNotMoved: { count: number }
  toastMoved: { id: string }
  toastRestored: { total: number }
  boardAdd: { column: string }
  boardCollapse: { column: string }
  boardExpand: { column: string }
  boardLimit: { count: number; limit: number }
  boardExceeded: { count: number; over: number }
  reorderMove: { name: string }
  reorderPosition: { name: string; position: number; total: number }
  viewSortCount: { count: number }
  viewGroupCount: { count: number }
  viewDirection: { name: string }
  viewLast: { count: number }
  viewNext: { count: number }
  viewDate: { date: string }
  viewNumber: { number: string }
  viewValues: { first: string; second: string }
  viewCount: { count: number }
  viewMore: { count: number }
  viewAll: { count: number }
  viewAny: { count: number }
  viewAnyOf: { count: number }
  viewAnyNamed: { first: string; count: number }
  viewNoneOf: { count: number }
  viewAllOf: { count: number }
  formEdit: { field: string }
  bulkIds: { action: string; ids: string }
  bulkExcept: { action: string; ids: string }
  bulkSelected: { count: number }
  bulkAll: { count: number }
  bulkHidden: { count: number; hidden: number }
  gridRangeSelected: { rows: number; columns: number }
  gridCopied: { count: number }
  gridSkipped: { count: number }
  gridSelectRow: { title: string }
  gridResize: { header: string }
  gridColumnMenu: { header: string }
  gridRecord: { id: string }
  gridUnique: { title: string; record: string }
  gridOpened: { title: string }
  gridCommitError: { record: string; header: string; error: string }
  gridDiscarded: { header: string }
  gridMore: { count: number }
  gridMoreLabel: { count: number }
  gridItems: { count: number }
  gridLate: { count: number }
  gridHours: { count: number }
  gridDate: { day: number }
  gridDates: { start: number; end: number }
  gridSprint: { number: number }
  foundationPanel: { section: string; theme: string; density: string }
  foundationRole: { role: string }
  foundationValue: { value: string; source: string }
  foundationUtility: { utility: string }
  foundationGlyph: { glyph: string }
  tagRemove: { label: string }
  avatarParticipants: { names: string }
  avatarOverflow: { count: number }
  avatarOverflowText: { count: number }
  tabCount: { count: number }
  badgeCount: { count: number }
  badgeOverflow: { count: number }
  badgeInboxCount: { count: number }
  badgeTasksCount: { count: number }
  metricFilterActive: { label: string }
  metricPercent: { value: number }
  metricNumber: { value: number }
  buttonLastAction: { action: string }
  menuSelected: { item: string }
  timelineYear: { year: number }
  timelineMonthHeader: { year: number; month: string }
  timelineMonthShort: { month: string }
  timelineQuarter: { quarter: number }
  timelineQuarterYear: { year: number; quarter: number }
  timelineHalfYear: { half: number }
  timelineWeekTick: { month: string; day: number }
  timelineDayTick: { day: number; weekday: string }
  timelinePersonIndexed: { name: string; index: number }
  timelineStatScheduled: { count: number }
  timelineStatEstimate: { hours: number }
  timelineStatUnscheduled: { count: number }
  timelineSplitResize: { pane: string }
  timelineSplitCollapse: { pane: string }
  timelineSplitRestore: { pane: string }
  timelineBarName: { title: string; start: string; end: string }
  timelineBarDescription: { type: string; node: string; count: string }
  timelineBarDescriptionDimmed: { type: string; node: string; count: string }
  timelineClusterTitle: { count: number }
  timelineLinkCount: { count: number }
  timelineLinkSummary: { value: string; summary: string }
  timelineMilestoneName: { title: string; date: string }
  timelineDateShort: { month: string; day: number }
  timelineDateRange: { start: string; end: string }
  timelineMoves: { count: number }
  timelineFollows: { title: string }
  timelineLinkDraft: { from: string; to: string; kind: string }
  timelineLinkSource: { title: string }
  panelValue: { field: string }
  panelFieldOperator: { field: string }
  panelRemoveCondition: { field: string }
  panelLimit: { count: number }
  signInTo: { organization: string }
  invitationTitle: { name: string }
  invitationDetail: { organization: string }
}
export type Message = Exclude<
  keyof typeof resources.en.translation,
  keyof Variables | `${keyof Variables}_${'one' | 'other'}`
>
type MessageArgs =
  [Message] | { [K in keyof Variables]: [K, Variables[K]] }[keyof Variables]

function messages(lng: Locale) {
  const instance = createInstance()
  void instance.init({
    lng,
    resources,
    initAsync: false,
    fallbackLng: false,
    interpolation: { escapeValue: false },
  })
  return instance
}

const catalogs = { en: messages('en'), 'zh-CN': messages('zh-CN') }
export function LocaleProvider({
  locale,
  children,
}: {
  locale: Locale
  children: ReactNode
}) {
  return createElement(I18nextProvider, { i18n: catalogs[locale] }, children)
}
export function useMessages() {
  const { t } = useTranslation()
  return (...[key, values]: MessageArgs) =>
    values === undefined ? t(key) : t(key, values)
}
