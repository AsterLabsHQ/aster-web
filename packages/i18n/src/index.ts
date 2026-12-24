import { createCatalog, type Plain } from './catalog'
import { currentDay, momentTexts } from './moments'

export type { Locale } from './catalog'
import en from './en.json'
import zh from './zh-CN.json'

const texts = { en, 'zh-CN': zh }

export type Variables = {
  itemsChanged: { count: number }
  inboxCount: { count: number }
  inboxAsks: { name: string; space: string }
  inboxAsksUnknown: { space: string }
  inboxApproved: { space: string }
  inboxRejected: { space: string }
  inboxSuperseded: { space: string }
  inboxField: { label: string; value: string }
  inboxMerged: { events: string }
  chartTooLong: { count: number }
  historyChanged: { field: string }
  historyChanges: { count: number }
  itemsHours: { hours: string }
  itemsPercent: { percent: string }
  itemsRequired: { field: string }
  stepDetail: { status: string }
  stepOptional: { field: string }
  textMost: { most: number }
  createTitle: { type: string }
  createMissing: { fields: string }
  createDone: { item: string }
  itemsRangeStart: { field: string }
  itemsRangeEnd: { field: string }
  activityLatest: { count: number }
  searchCount: { count: number }
  composerBytesLeft: { count: number }
  composerBytesOver: { count: number }
  composerAgentNote: { names: string }
  tagsAdd: { word: string }
  boardShowMore: { count: number }
  flowAfter: { names: string }
  boardMoved: { record: string; column: string }
  boardMovedLane: { record: string; lane: string }
  boardMovedBoth: { record: string; column: string; lane: string }
  boardSorted: { fields: string }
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
  textOvertaken: { field: string }
  bulkSelected: { count: number }
  bulkAll: { count: number }
  gridRangeSelected: { rows: number; columns: number }
  gridCopied: { count: number }
  gridSkipped: { count: number }
  gridSelectRow: { title: string }
  gridResize: { header: string }
  gridColumnMenu: { header: string }
  gridCommitError: { record: string; header: string; error: string }
  gridDiscarded: { header: string }
  gridMore: { count: number }
  gridMoreLabel: { count: number }
  gridItems: { count: number }
  gridLate: { count: number }
  tagRemove: { label: string }
  avatarOverflow: { count: number }
  badgeCount: { count: number }
  badgeOverflow: { count: number }
  metricNumber: { value: number }
  timelineYear: { year: number }
  timelineMonthHeader: { year: number; month: string }
  timelineMonthShort: { month: string }
  timelineQuarter: { quarter: number }
  timelineQuarterYear: { year: number; quarter: number }
  timelineHalfYear: { half: number }
  timelineWeekTick: { month: string; day: number }
  timelineDayTick: { day: number; weekday: string }
  timelineSplitResize: { pane: string }
  timelineSplitCollapse: { pane: string }
  timelineSplitRestore: { pane: string }
  timelineStatScheduled: { count: number }
  timelineStatEstimate: { hours: number }
  timelineStatUnscheduled: { count: number }
  peopleSome: { count: number; total: number }
  peopleWaitingCount: { count: number }
  timelineNoDates: { title: string }
  timelineBarName: { title: string; start: string; end: string }
  timelineClusterTitle: { count: number }
  timelineLinkSummary: { value: string; summary: string }
  timelineDateShort: { month: string; day: number }
  timelineDateRange: { start: string; end: string }
  panelValue: { field: string }
  panelFieldOperator: { field: string }
  panelRemoveCondition: { field: string }
  panelLimit: { count: number }
  signInTo: { organization: string }
  invitationTitle: { name: string }
  invitationDetail: { organization: string }
}
export type Message = Plain<keyof typeof texts.en, Variables>

export const { LocaleProvider, useLocale, useMessages } = createCatalog<
  Message,
  Variables
>(texts)

export { currentDay }
export function useMomentTexts(today: ReturnType<typeof currentDay>) {
  return momentTexts(useLocale(), today)
}
