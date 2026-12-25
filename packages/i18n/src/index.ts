import {
  createMessages,
  createTexts,
  useLocale,
  type Locale,
  type Plain,
} from './catalog'
import { currentDay, momentTexts } from './moments'
import startEn from './start/en.json'
import startZh from './start/zh-CN.json'

export { LocaleProvider, useLocale } from './catalog'
export type { Locale, Texts } from './catalog'

const start = { en: startEn, zh: startZh }
const english = createTexts('en', start.en)
const chinese = createTexts('zh-CN', start.zh)
// Enough to say that the app is starting, or why it cannot.
export const startTexts = (locale: Locale) =>
  locale === 'en' ? english : chinese

// Everything else. A person loads only their own language.
const readEnglish = async () => (await import('./en.json')).default
const readChinese = async () => (await import('./zh-CN.json')).default
export async function loadTexts(locale: Locale) {
  return locale === 'en'
    ? createTexts(locale, { ...start.en, ...(await readEnglish()) })
    : createTexts(locale, { ...start.zh, ...(await readChinese()) })
}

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
  membersOf: { name: string }
  membersAddTo: { name: string }
  memberNotAdded: { name: string; reason: string }
  memberRoleOf: { name: string }
  memberRemoveOne: { name: string }
  memberRemove: { name: string }
  memberLeave: { name: string }
  memberStepDown: { name: string }
  settingsOf: { name: string }
  settingsSaved: { name: string }
  settingsNotSaved: { name: string }
  recycleSpaceTitle: { name: string }
  recycleSpaceConfirm: { name: string }
  recycleProjectTitle: { name: string }
  recycleMoved: { name: string }
  recycleMoveFailed: { name: string }
  recycleRestoreOne: { name: string }
  recycleRestored: { name: string }
  recycleRestoreFailed: { name: string }
  recycleDeletedOn: { date: string }
  recycleProjectMeta: { space: string; date: string }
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
  directoryCount: { count: number }
  directoryActionsOf: { name: string }
  directoryLinkTitle: { name: string }
  directoryLinkExpires: { time: string }
  directoryNotChanged: { name: string }
  nodeProgress: { done: number; count: number }
  nodeConfirmedOn: { time: string }
  nodeCompletedOn: { time: string }
  nodeReturned: { name: string; node: string; reason: string }
  nodeCompleteTitle: { name: string }
  nodeConfirmTitle: { name: string }
  nodeLacking: { fields: string }
  nodeOverrideTitle: { name: string }
  nodeReturnTitle: { name: string }
  nodeTextLong: { count: number }
  linksRemoveOne: { title: string }
  linksRemoved: { title: string }
  linksNotRemoved: { title: string }
  linksNotAdded: { title: string }
  linksNotAddedWhy: { title: string; reason: string }
  directoryInviteTitle: { name: string }
  directoryAddedLinkFailed: { name: string }
  directoryChangeLoginDetail: { name: string }
  directoryResetTitle: { name: string }
  directoryDeactivateTitle: { name: string }
  workTimeMyTotal: { duration: string }
  workTimeTeamTotal: { duration: string }
  workTimeHoursMinutes: { hours: number; minutes: number }
  workTimeHours: { hours: number }
  workTimeMinutes: { minutes: number }
  workTimeActionsOf: { date: string; duration: string }
  spaceAuditOf: { name: string }
  spaceAuditDetailsOf: { event: string; time: string }
  spaceAuditPeopleMore: { names: string; count: number }
  spaceAuditChange: { before: string; after: string }
}
export type Message = Plain<
  keyof typeof start.en | keyof Awaited<ReturnType<typeof readEnglish>>,
  Variables
>

export const useMessages = createMessages<Message, Variables>()

export { currentDay }
export function useMomentTexts(today: ReturnType<typeof currentDay>) {
  return momentTexts(useLocale(), today)
}
