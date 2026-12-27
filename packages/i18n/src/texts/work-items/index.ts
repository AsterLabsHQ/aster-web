import type { Plain } from '../../catalog'
import { createLaterMessages } from '../../later'
import type * as shared from '../shared'
import type en from './en.json'

// The values that a text takes.
export type Variables = {
  exportAllCount: { count: number }
  exportSelectedCount: { count: number }
  exportRows: { count: number }
  exportProgress: { count: number; written: number }
  exportExpires: { date: string }
  exportRemove: { name: string }
  movePlace: { space: string; project: string }
  moveOption: { option: string; field: string }
  moveDone: { project: string }
  movedTo: { title: string }
  movedFrom: { title: string }
  moveMembers: { count: number }
  moveRelations: { count: number }
  moveWorkTime: { count: number }
  moveFiles: { count: number }
  moveOmitted: { count: number }
  changeTypeKeep: { field: string }
  changeTypeCount: { relation: string; count: number }
  savedCopyOf: { name: string }
  savedDeleteTitle: { name: string }
  savedShareTitle: { name: string }
  savedQuickRemove: { name: string }
  duplicateDropped: { fields: string }
  duplicateUnknown: { count: number }
  itemFollowers: { count: number }
  itemArchivedOn: { date: string }
  itemFrozenBy: { name: string; date: string }
  itemTerminatedBy: { name: string; date: string }
  itemsChanged: { count: number }
  itemsArchiveCount: { count: number }
  itemsUnreadableGroup: { count: number }
  calendarJoined: { first: string; second: string }
  calendarMore: { count: number }
  calendarAdd: { day: string }
  chartTooLong: { count: number }
  chartColorOf: { name: string }
  chartColorValue: { name: string; value: string }
  historyChanged: { field: string }
  historyChanges: { count: number }
  itemsHours: { hours: string }
  itemsPercent: { percent: string }
  itemsRequired: { field: string }
  stepDetail: { status: string }
  stepOptional: { field: string }
  createTitle: { type: string }
  createMissing: { fields: string }
  itemsRangeStart: { field: string }
  itemsRangeEnd: { field: string }
  itemsNoStep: { title: string }
  activityLatest: { count: number }
  commentReplyCount: { count: number }
  reactionMore: { count: number }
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
  gridItems: { count: number }
  gridLate: { count: number }
  tagRemove: { label: string }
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
  peopleOver: { count: number }
  peopleOverDates: { summary: string; dates: string }
  peopleWaitingCount: { count: number }
  mineCount: { count: number }
  sprintsOf: { project: string }
  sprintLeft: { count: number }
  sprintLate: { count: number }
  sprintDone: { done: number; count: number }
  sprintShare: { done: number; count: number }
  sprintNumber: { value: number }
  sprintBurndownText: { from: number; left: number }
  sprintDayHint: { date: string; left: number; count: number }
  sprintDayUnknown: { date: string; count: number }
  sprintMoveDetail: { count: number }
  sprintTargetOption: { title: string; state: string }
  sprintMoved: { count: number }
  sprintSkipped: { count: number }
  mineNode: { names: string }
  mineNodes: { names: string }
  mineMore: { names: string; count: number }
  mineNodeDate: { name: string; date: string }
  minePastDue: { date: string }
  mineDueToday: { date: string }
  mineStateCount: { state: string; count: number }
  myTimeStandard: { duration: string }
  myTimePercent: { value: number }
  myTimeDayHint: { date: string; logged: string; available: string }
  myTimeTooLong: { count: number }
  timelineNoDates: { title: string }
  timelineBarName: { title: string; start: string; end: string }
  timelineClusterTitle: { count: number }
  timelineDateShort: { month: string; day: number }
  panelValue: { field: string }
  panelFieldOperator: { field: string }
  panelRemoveCondition: { field: string }
  panelLimit: { count: number }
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
  developmentUpdated: { moment: string }
  linksNotAddedWhy: { title: string; reason: string }
  workTimeMyTotal: { duration: string }
  workTimeTeamTotal: { duration: string }
  workTimeHoursMinutes: { hours: number; minutes: number }
  workTimeHours: { hours: number }
  workTimeMinutes: { minutes: number }
  fileSending: { sent: string; size: string }
  fileRetry: { name: string }
  fileRemove: { name: string }
  fileBytes: { count: number }
  fileKilobytes: { size: number }
  fileMegabytes: { size: number }
  fileGigabytes: { size: number }
  fileMost: { count: number }
  fileCount: { count: number }
  fileAddTo: { field: string }
  filePlace: { index: number; count: number }
  workTimeActionsOf: { date: string; duration: string }
}

export type Message = shared.Message | Plain<keyof typeof en, Variables>

export const useMessages = createLaterMessages<
  Message,
  shared.Variables & Variables
>('items')
