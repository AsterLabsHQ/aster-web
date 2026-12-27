// The texts of the examples. Only Storybook loads them.
import { addTexts, createMessages, type Locale, type Plain } from './catalog'
import { loadTexts } from './index'
import type * as fieldSettings from './texts/field-settings'
import type * as itemWorkflow from './texts/item-workflow'
import type * as panoramas from './texts/panoramas'
import type * as organization from './texts/organization'
import type * as applications from './texts/applications'
import type * as planningTeams from './texts/planning-teams'
import type * as workCalendar from './texts/work-calendar'
import type * as memberHours from './texts/member-hours'
import type * as invitations from './texts/invitations'
import type * as events from './texts/automation-events'
import type * as automation from './texts/automation'
import type * as identity from './texts/identity'
import type * as inbox from './texts/inbox'
import type * as metrics from './texts/metrics'
import type * as identitySettings from './texts/identity-settings'
import type * as inboxPreferences from './texts/inbox-preferences'
import type * as projectSettings from './texts/project-settings'
import type * as recordFiles from './texts/record-files'
import type * as bulk from './texts/bulk'
import type * as search from './texts/search'
import type * as shared from './texts/shared'
import type * as spaces from './texts/spaces'
import type * as spaceSettings from './texts/space-settings'
import type * as web from './texts/web'
import type * as workItems from './texts/work-items'
import storiesEn from './stories/en.json'
import storiesZh from './stories/zh-CN.json'

export { LocaleProvider } from './catalog'
export type { Locale } from './catalog'

const own = { en: storiesEn, 'zh-CN': storiesZh }
// An example can use any group. Bring them all before the first example renders.
async function allTexts(locale: Locale) {
  const { later, ...texts } = await loadTexts(locale, () =>
    Error('Story texts failed to load'),
  )
  const arrivals = Array.from(later.values(), (group) => group())
  await Promise.all(
    arrivals.filter((one) => one !== undefined).map((one) => one.arriving),
  )
  addTexts(texts, own[locale])
  return texts
}
const [english, chinese] = await Promise.all([
  allTexts('en'),
  allTexts('zh-CN'),
])
export const textsOf = (locale: Locale) => (locale === 'en' ? english : chinese)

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
  metricExampleExact: { value: string }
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
  timelineBarDescription: { type: string; node: string; count: string }
  timelineBarDescriptionDimmed: { type: string; node: string; count: string }
  timelineLinkCount: { count: number }
  timelineMilestoneName: { title: string; date: string }
  timelineMoves: { count: number }
  timelineFollows: { title: string }
  timelineLinkDraft: { from: string; to: string; kind: string }
  timelineLinkSource: { title: string }
  memberListRoleLabel: { name: string }
  memberListRemoveLabel: { name: string }
  memberListMenuLabel: { name: string }
  actionListRestoreOne: { name: string }
  actionListActionsOf: { name: string }
}
type Product = applications.Variables &
  fieldSettings.Variables &
  itemWorkflow.Variables &
  panoramas.Variables &
  planningTeams.Variables &
  organization.Variables &
  workCalendar.Variables &
  memberHours.Variables &
  invitations.Variables &
  events.Variables &
  automation.Variables &
  identity.Variables &
  inbox.Variables &
  metrics.Variables &
  identitySettings.Variables &
  inboxPreferences.Variables &
  projectSettings.Variables &
  recordFiles.Variables &
  bulk.Variables &
  search.Variables &
  shared.Variables &
  spaces.Variables &
  spaceSettings.Variables &
  web.Variables &
  workItems.Variables
export type Message =
  | fieldSettings.Message
  | itemWorkflow.Message
  | panoramas.Message
  | organization.Message
  | applications.Message
  | planningTeams.Message
  | workCalendar.Message
  | memberHours.Message
  | invitations.Message
  | automation.Message
  | identity.Message
  | inbox.Message
  | metrics.Message
  | identitySettings.Message
  | inboxPreferences.Message
  | projectSettings.Message
  | recordFiles.Message
  | bulk.Message
  | search.Message
  | shared.Message
  | spaces.Message
  | spaceSettings.Message
  | web.Message
  | workItems.Message
  | Plain<keyof typeof own.en, StoryVariables>

export const useMessages = createMessages<Message, Product & StoryVariables>()
