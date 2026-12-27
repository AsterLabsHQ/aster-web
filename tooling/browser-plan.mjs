import assert from 'node:assert/strict'
import { existsSync, globSync, readFileSync } from 'node:fs'
import { pnpm } from './run.mjs'
const engines = ['chromium', 'firefox', 'webkit']
const shell = [
  'sign-in opens the requested address and sign-out leaves it',
  'spaces and projects lead to each other',
  'a place that is not there says so',
  'a work item saves its fields one after the other',
  'a value that is cut shows in full',
  'a work item keeps the change of somebody else',
  'a comment is sent once',
  'a comment takes replies',
  'a long thread shows its newest replies first',
  'a reaction shows at once and goes back when refused',
  'a deleted comment stays while it has replies',
  'a viewer only reads comments',
  'a comment waits for its files and shows them',
  'files can be dropped, sent again and removed',
  'a field of an item keeps files',
  'a picture of an item opens in the page',
  'a new item waits for its files',
  'the activity shows changes and comments in order',
  'a longer text and tags change in place',
  'a text of somebody else is not replaced unseen',
  'a longer text and tags have limits',
  'a step asks for what it needs',
  'a step keeps the changes of somebody else',
  'an administrator gives people a role',
  'an item follows the layout of its project',
  'a viewer reads a work item',
  'following an item rolls back on refusal and lists followers by page',
  'a termination asks for an enabled reason and can be resumed',
  'a frozen item allows comments and can be unfrozen',
  'an archive can be undone with the new revision',
  'an archived item can be read and restored in place',
  'an archived drawer restores in place and closes on archive',
  'a refused archive restore stays on its row',
  'deletion without a matching first page entry has no undo',
  'a drawer closes on delete and the project recycle bin restores the item',
  'a stale item waits for a new lifecycle decision',
  'a viewer can copy the link and read the archive without restoring',
  'an administrator orders and disables termination reasons',
  'a drawer copy keeps its title on refusal and reports dropped fields',
  'a filtered export offers a download after closing the dialog',
  'the fourth export is refused and failed files explain why',
  'an export of selected rows sends only their IDs',
  'a field change needs explicit clearing and a fresh review after a conflict',
  'status and node actions explain which workflows can change',
  'a frozen selection excludes late matches and can reselect refused items',
  'a running bulk change can be canceled after reloading',
  'archive keeps refused selections and confirms new previews before undo',
  'deletion confirms the count and both project bins support bulk recovery',
  'assign to me handles a double click and skips unchanged owners',
  'leaving before the quick preview returns cancels the change',
  'a failed quick preview keeps the selection without retrying',
  'a quick write conflict shows current owners and needs a new decision',
  'mark done asks for its required form before any preview',
  'mark done asks which finished status applies',
  'mark done reuses a preview that also archives the item',
  'mark done waits for confirmation above the direct limit',
  'a corrected import needs confirmation again after a stale preview',
  'an update import requires an identifier column',
  'a second import in one project is refused',
  'an import refreshes the list and reports completion after closing',
  'a list follows the changes of others and stays in its place',
  'an open item follows others, but not under an open editor',
  'a project is renamed after somebody else was faster',
  'a type becomes a sprint type and keeps the relation that fills it',
  'a list shows what is in the active sprints',
  'a type change keeps a mapping and a required value across a stale preview',
  'a viewer can share an item without copying it or changing its type',
  'a move keeps both mappings across a stale preview and opens the new item',
  'a blocked move explains why and leaves the original open',
  'a moved original opens the new item instead of offering Resume',
  'a member logs work time after validation and daily limit refusals',
  'a member retries a stale work time edit and voids the entry',
  'a viewer sees own work time without actions and disabled types hide the tab',
  'a project makes a new item',
  'several new items come one after the other',
  'a new item keeps what a person wrote',
  'a new item stays as it is while it is sent',
  'a new item asks for the fields of its type',
  'a new item says what it cannot take',
  'a new item asks for the people of a role',
  'the fields of a new item depend on each other',
  'the fields of an item depend on each other',
  'a viewer makes no items',
  'a list opens at any place',
  'a list asks for what the query says',
  'a list saves a cell',
  'a list changes several items together',
  'a list saves task hours and keeps the dates',
  'a list opens an item beside it',
  'a list goes on after a failure',
  'a list makes a new item',
  'a viewer reads a list',
  'a board reads its columns in windows',
  'a card moves by keyboard and keeps its place',
  'a card is dragged between its neighbors',
  'a refused card goes back',
  'a card asks for the form of its step',
  'a move that archives asks first',
  'a column starts a new item with its value',
  'a grouped table folds and moves an edited item',
  'rows are put in order by hand',
  'a card goes to another column and lane at once',
  'a viewer reads a board',
  'a saved view opens, resets and replaces its criteria',
  'a list becomes a personal or shared view',
  'a competing view save keeps the draft until a fresh read',
  'quick filters travel in a link and can be edited',
  'a view can be renamed, copied and deleted',
  'a module opens its default and can leave a missing view',
  'a viewer can read a saved or fixed list',
  'a saved view remembers its layout',
  'a saved view keeps its scale, color and group',
  'a saved board keeps its lanes and limits',
  'creating a space opens it and lists it in the switcher',
  'creating a project chooses a template and retries with the same key',
  'an administrator changes and removes members',
  'adding members goes on after a refusal',
  'the last administrator stays and others leave',
  'a handover keeps its choices through a conflict and previews remaining work',
  'a blocked removal offers handover and waits for an explicit removal',
  'a handover refreshes My work after the dialog closes',
  'a handover refreshes the open project list',
  'a deactivated member can hand over work in a chosen project',
  'a project editor cannot start a handover',
  'a refused start hides the previous handover preview',
  'a project applicant asks and withdraws',
  'a space opens after an approver admits the applicant',
  'a hidden space discloses nothing',
  'a project administrator grants another role',
  'a reviewer sees that another person decided first',
  'an administrator changes space settings',
  'stale space settings keep local edits and non-admins have no entry',
  'a space administrator creates a group by searching for a department',
  'group search starts above ten and finds names beyond the first page',
  'a stale group keeps edits and reads the latest membership',
  'deactivation waits for all references and asks once',
  'system departments share one revision and keep the last administrator',
  'a project rule keeps missing and inactive groups alongside a new group',
  'a space member cannot manage groups even by address',
  'a space administrator creates a channel and rotates its one-time secret',
  'channel edits and deletion require a fresh decision after a conflict',
  'a space member cannot open channels even by address',
  'an administrator adds a field and publishes it',
  'an administrator adds, retires and removes types',
  'an administrator changes a workflow and moves its items',
  'an administrator builds a workflow of nodes',
  'an administrator says which way an item takes',
  'an administrator adds a role and removes another',
  'an administrator says how items belong together',
  'an administrator says who sees and changes what',
  'an administrator says who may do what with items',
  'an administrator says what a step asks for',
  'an administrator chooses what a new item asks for',
  'an administrator sets and clears defaults for new items',
  'an administrator arranges the page of an item',
  'an administrator goes back to an earlier version',
  'an administrator orders the navigation of a project',
  'a draft survives other administrators and refusals',
  'an editor cannot change what a project tracks',
  'an administrator colors choices and statuses from the keyboard',
  'number formats keep exact values through a draft conflict',
  'an item displays configured numbers and edits plain values',
  'an administrator orders workflows for new items',
  'a new item leaves the workflow choice to the project',
  'a new item keeps its input across a business line conflict',
  'an administrator changes and clears a completion message',
  'a completion tip opens above the conclusions and stays on refusal',
  'a tip alone asks for confirmation in the My work drawer',
  'a menu override shows the completion tip with the reason',
  'a node without questions or a tip completes in one step',
  'a new automation rule saves its condition and reordered steps',
  'a date rule keeps its repeat and sends a channel message',
  'a missing channel stays selected until an administrator replaces it',
  'a weekly collection uses a local time and keeps its filters during a conflict',
  'a recurring rule changes its schedule and preserves the digest',
  'a stale automation rule keeps the unsaved input',
  'a dwell rule keeps all its settings through pause and resume',
  'a failed automation run explains its steps and opens the item',
  'a project without an executor explains how to enable automation',
  'a space administrator reads the audit log and opens event details',
  'a space audit log goes away with the rights to it',
  'audit filters send exact query parameters and clear empty results',
  'non-administrators cannot view a space audit log',
  'an administrator adds a member and copies the setup link',
  'an owner changes roles and toggles member activation',
  'each member gets a link and a login of their own',
  'admins see read-only roles and members have no directory access',
  'losing the organization role hides open settings and the menu entry',
  'only organization administrators can open organization settings',
  'a registered application resumes installation and shows each secret once',
  'an administrator installs a shared application from automation',
  'an application grant requires project authority and limits assignment to editors',
  'planning team edits keep every roster and review concurrent changes',
  'work calendar previews named holidays and ordered exceptions before saving',
  'work calendar keeps edits through a conflict and explains missing holiday years',
  'working hours keep absences and edits through a conflict',
  'working hours use the calendar again after an explicit reset',
  'inviting people keeps the whole list through corrections and a refusal',
  'invitation actions confirm replacement and withdrawal and show a competing decision',
  'an item gets links and loses them again',
  'a viewer reads the links of an item',
  'an item gets a pull request and loses it again',
  'a viewer reads the development work of an item',
  'an item passes its nodes and goes back',
  'a viewer reads the nodes of an item',
  'a space administrator recycles a space and undoes it',
  'a project administrator recycles and restores a project',
  'the recycle bin loads more pages and keeps focus on keyboard restore',
  'the schedule shows the work of each person',
  'the schedule asks for people, dates and an order',
  'the schedule goes on after a failure',
  'the schedule stays at its place after a change',
  'the inbox shows what happened and opens it',
  'the inbox marks messages as read',
  'the inbox keeps what is new unread',
  'the inbox words every kind of message',
  'the inbox goes on without its page',
  'the inbox goes on after a failure',
  'the inbox notices new messages',
  'cross-project views open items and continue a server query',
  'cross-project views suggest mappings and keep edits after a conflict',
  'cross-project views manage grants and remove fixed items',
  'cross-project views hide grants when access is revoked and reloading fails',
  'cross-project views confirm deletion and restore in their home space',
  'my work counts whole groups by due date',
  'my work continues projects across pages',
  'my work shows what waits for the member',
  'my work refreshes after a change in the drawer',
  'my work retries a failed read and shows an empty list',
  'my work time stands against the available time',
  'my work time moves through the weeks',
  'an administrator creates a board and a chart',
  'a conflicting chart edit keeps the draft until a decision',
  'a bar opens its items at the displayed revisions',
  'a failed chart retries independently of its neighbours',
  'a board viewer sees no editing commands',
  'an unsupported chart stays intact when resized',
  'a stale drilldown refreshes its chart',
  'sprints lead from their list to how each one goes',
  'a sprint hands on what is not finished',
  'the items of a sprint open beside it',
  'a viewer only reads the sprints',
  'the search finds an item and opens it',
  'the search opens from the rail and goes back',
  'the search waits for its answer',
  'the search opens above a menu',
  'the search leaves the page when it cannot load',
  'a member changes the password from personal settings',
  'personal notifications save and roll back a refused edit',
  'a member ends one session and all other sessions',
  'a member connects a sign-in service and disconnects it',
  'the last sign-in method stays connected after a refusal',
  'an active session renews before it expires',
  'the focus follows to the next page',
  'a page that fails leaves the frame around it',
  'a sidebar without projects can ask again',
  'a page without an answer can ask again',
  'a session that ended leads to the sign-in',
  'a session without an answer can be checked again',
  'an invitation sets the password and signs in',
  'a wrong link in the open tab leaves no token in the address',
  'deep link /s/a/p/b/v/c?ticket=private',
  'deep link /s/a/p/b/v/c?record=1&record=2',
  'deep link /s/a/p/b/r/not-an-item',
  'deep link /missing',
  'missing runtime configuration stops startup',
  'reload after missing configuration',
  'reload after offline import',
  'a language that cannot load says so in its own words',
  'a page waits for its texts, and the ones before do not',
  'a missing lazy chunk preserves the tab',
  'offline import',
  'module execution error',
  'route render error',
  'global render error',
  'route exit discards pending work',
  'production CSP',
]
const smoke = 'dark-compact-zh-CN'
const cells = ['dark', 'light'].flatMap((theme) =>
  ['compact', 'comfortable'].flatMap((density) =>
    ['en', 'zh-CN'].map((locale) => [theme, density, locale].join('-')),
  ),
)
const galleries = [
  'colors',
  'options',
  'avatars',
  'work-items',
  'typography',
  'surfaces',
  'icons',
].map((name) => 'foundation-' + name)
const board = ['light-comfortable-zh-CN', 'dark-compact-en'].flatMap((cell) =>
  [
    'opened',
    'board',
    'selection',
    'toolbar',
    'narrow',
    'manual',
    'forbidden',
    'sorted',
    'menu',
    'swimlanes',
    'swimlanes-scrolled',
    'swimlanes-drag',
    'swimlanes-narrow',
  ].map((name) => 'board-' + name + '-' + cell),
)
const calendar = ['light-comfortable-zh-CN', 'dark-compact-en'].flatMap(
  (cell) =>
    ['month', 'week', 'narrow', 'list', 'dragging'].map(
      (name) => 'calendar-' + name + '-' + cell,
    ),
)
const confirmPictures = ['light-comfortable-zh-CN', 'dark-compact-en'].flatMap(
  (cell) =>
    ['primary', 'destructive', 'failing'].map(
      (name) => 'confirm-' + name + '-' + cell,
    ),
)
const activity = ['light-comfortable-zh-CN', 'dark-compact-en'].flatMap(
  (cell) =>
    ['feed', 'states', 'narrow', 'threads', 'files'].map(
      (name) => 'activity-' + name + '-' + cell,
    ),
)
const markdown = ['light-comfortable-zh-CN', 'dark-compact-en'].flatMap(
  (cell) =>
    ['comment', 'states', 'narrow'].map(
      (name) => 'markdown-' + name + '-' + cell,
    ),
)
const composer = ['light-comfortable-zh-CN', 'dark-compact-en'].flatMap(
  (cell) =>
    [
      'rest',
      'written',
      'people',
      'bar',
      'link',
      'correction',
      'limit',
      'narrow',
    ].map((name) => 'composer-' + name + '-' + cell),
)
const textSections = ['light-comfortable-zh-CN', 'dark-compact-en'].flatMap(
  (cell) =>
    ['rest', 'editing', 'states', 'narrow'].map(
      (name) => 'text-section-' + name + '-' + cell,
    ),
)
const metricCharts = ['light-comfortable-zh-CN', 'dark-compact-en'].flatMap(
  (cell) =>
    ['kinds', 'extremes'].map((name) => 'metric-chart-' + name + '-' + cell),
)
const workItems = ['light-comfortable-zh-CN', 'dark-compact-en'].flatMap(
  (cell) =>
    [
      'table',
      'gantt',
      'drawing',
      'board',
      'calendar',
      'drawer',
      'bugs',
      'narrow',
    ].map((name) => 'work-items-' + name + '-' + cell),
)
const entry = ['light-comfortable-zh-CN', 'dark-compact-en'].flatMap((cell) =>
  ['start', 'refused', 'invitation', 'gone', 'narrow'].map(
    (name) => 'entry-' + name + '-' + cell,
  ),
)
const agent = ['light-comfortable-zh-CN', 'dark-compact-en'].flatMap((cell) =>
  ['running', 'waiting', 'states', 'plan', 'log', 'narrow'].map(
    (name) => 'agent-' + name + '-' + cell,
  ),
)
const workflow = ['light-comfortable-zh-CN', 'dark-compact-en'].flatMap(
  (cell) =>
    ['flow', 'branches', 'cards', 'narrow'].map(
      (name) => 'workflow-' + name + '-' + cell,
    ),
)
const toast = ['light-comfortable-zh-CN', 'dark-compact-en'].flatMap((cell) =>
  ['tones', 'stack', 'narrow'].map((name) => 'toast-' + name + '-' + cell),
)
const drawer = [
  'drawer-keyboard-light-comfortable-zh-CN',
  ...['light-comfortable-zh-CN', 'dark-compact-en'].flatMap((cell) =>
    ['item', 'scrolled', 'narrow', 'loading', 'failed'].map(
      (name) => 'drawer-' + name + '-' + cell,
    ),
  ),
]
const viewQuery = ['light-comfortable-zh-CN', 'dark-compact-en'].flatMap(
  (cell) =>
    [
      'toolbar',
      'panel',
      'group',
      'editor',
      'narrow',
      'unknown',
      'sort',
      'grouping',
      'empty-filter',
      'empty-sort',
      'empty-group',
      'page',
    ].map((name) => 'view-' + name + '-' + cell),
)
const forms = ['light-comfortable-zh-CN', 'dark-compact-en'].flatMap((cell) =>
  [
    'sheet',
    'select',
    'options',
    'people',
    'searching',
    'one',
    'two',
    'block',
    'empty',
    'details',
  ].map((state) => 'form-' + state + '-' + cell),
)
const appShell = ['light-comfortable-zh-CN', 'dark-compact-en'].flatMap(
  (cell) =>
    ['workspace', 'drawer', 'long', 'states'].map(
      (state) => 'app-shell-' + state + '-' + cell,
    ),
)
const choices = ['light-comfortable-zh-CN', 'dark-compact-en'].flatMap((cell) =>
  ['sheet', 'settings', 'narrow', 'breadcrumb'].map(
    (state) => 'choice-' + state + '-' + cell,
  ),
)
const smokeProbes = [
  ...['primary', 'destructive', 'failing'].map(
    (name) => 'confirm ' + name + ' @smoke',
  ),
  ...[
    'earlier',
    'follow',
    'reading',
    'jumpNew',
    'groupAbove',
    'groupAtEnd',
    'aboveGrows',
    'deleteAndAdd',
    'revealLater',
    'retryFailed',
    'deleteFocus',
  ].map((name) => 'activity ' + name + ' @smoke'),
  ...['sideways', 'links', 'tasks', 'hostile'].map(
    (name) => 'markdown ' + name + ' @smoke',
  ),
  ...[
    'formats',
    'same',
    'people',
    'bar',
    'link',
    'pasting',
    'pastingParts',
    'signs',
    'cancelling',
    'barPlace',
    'correction',
    'limit',
    'composing',
    'confirming',
    'loading',
    'passing',
    'failing',
    'failingCorrection',
  ].map((name) => 'composer ' + name + ' @smoke'),
  ...[
    'renaming',
    'refusing',
    'fields',
    'types',
    'flags',
    'pasting',
    'heading',
    'leaving',
    'closing',
    'creating',
    'bulk',
    'switching',
    'planning',
    'drawing',
    'sketching',
    'opening',
    'charting',
    'moving',
    'numbers',
    'failing',
    'dating',
  ].map((name) => 'work-items ' + name + ' @smoke'),
  ...['signing', 'refusing', 'revealing', 'inviting', 'retrying'].map(
    (name) => 'entry ' + name + ' @smoke',
  ),
  ...[
    'complete',
    'outside',
    'observer',
    'answer',
    'pause',
    'composition',
    'cancel',
    'announce',
    'fold',
    'follow',
    'earlier',
    'childQuestion',
    'delayedEarlier',
    'growLast',
    'expand',
  ].map((name) => 'agent ' + name + ' @smoke'),
  ...[
    'opening',
    'pointer',
    'retry',
    'comment',
    'draft',
    'sorting',
    'related',
    'loading',
    'following',
    'gridWork',
    'escape',
    'menu',
    'resizing',
    'modal',
    'scrolling',
    'board',
  ].map((name) => 'drawer ' + name + ' @smoke'),
  ...[
    'title',
    'pressure',
    'hints',
    'links',
    'skip',
    'position',
    'menu',
    'resize',
    'drawer',
    'wide',
    'fold',
    'switcher',
  ].map((name) => 'app shell ' + name + ' @smoke'),
  ...[
    'checkbox',
    'pending',
    'refusal',
    'reason',
    'radio',
    'alignment',
    'breadcrumb',
  ].map((name) => 'choice ' + name + ' @smoke'),
  ...[
    'scrolling',
    'isolatedScroll',
    'dense',
    'selection',
    'completion',
    'unavailable',
    'refusal',
    'wheel',
    'motion',
    'reducedMotion',
  ].map((name) => 'workflow ' + name + ' @smoke'),
  ...[
    'order',
    'motion',
    'focus',
    'undo',
    'hover',
    'action',
    'destructive',
    'replace',
    'swipe',
    'narrow-en',
    'narrow-zh',
    'dialog',
    'drawer',
  ].map((name) => 'toast ' + name + ' @smoke'),
  ...[
    'linePaint',
    'laneLinePaint',
    'laneMenuSelection',
    'laneMenuLimit',
    'laneEviction',
    'laneOnly',
    'laneEmpty',
    'laneEnds',
    'laneCommands',
    'laneSelection',
    'laneHeaders',
    'laneAnchor',
    'laneMore',
    'laneKeys',
    'laneMove',
    'laneOpen',
    'laneDenied',
    'laneEdge',
    'laneTail',
    'laneGrouping',
    'laneCost',
    'moveAll',
    'moveReading',
    'direct',
    'edge',
    'regroup',
    'changeResult',
    'cost',
    'manual',
    'refused',
    'queued',
    'samePlace',
    'sameSorted',
    'blocked',
    'sorted',
    'moveMenu',
    'reorder',
    'many',
    'interrupted',
    'arrival',
    'expand',
    'boundary',
    'cancel',
    'insert',
    'prepend',
    'remove',
    'gap',
    'keyboard',
    'distant',
    'columns',
    'selection',
    'pointer',
    'tooltip',
    'scroll',
    'mounts',
    'toolbar',
    'loading',
    'opened',
    'opened-lanes',
    'opened-drag',
    'opened-columns',
  ].map((name) => 'board ' + name + ' @smoke'),
  ...[
    'moving',
    'resizing',
    'giving',
    'clicking',
    'locked',
    'crowded',
    'creating',
    'fitting',
  ].map((name) => 'calendar ' + name + ' @smoke'),
  ...[
    'calendar',
    'busy',
    'people',
    'response',
    'unfinished',
    'mouse',
    'editor',
    'keyboard',
    'chips',
    'widths',
    'groups',
    'removeCondition',
    'composition',
    'draft',
    'ordering',
    'escape',
    'filterField',
    'sortField',
    'groupField',
    'sortKeys',
    'fieldComposition',
    'overflow',
    'cancelCondition',
    'outsideFilter',
    'outsideSort',
    'outsideGroup',
    'levels',
    'drag',
    'missing',
    'reorder',
    'search',
    'unknown',
  ].map((name) => 'view ' + name + ' @smoke'),
  ...[
    'textarea',
    'composition',
    'remote',
    'keyboard',
    'editing',
    'positions',
    'accessible',
    'hint',
    'readOnlyHint',
    'multiline',
    'schedule',
  ].map((name) => 'form ' + name + ' @smoke'),
  'motion preference and touch @smoke',
  'motion grid @smoke',
  'motion timeline chrome @smoke',
  'motion timeline navigation @smoke',
  'motion overlays @smoke',
  'motion-reduce chrome @smoke',
  'motion-reduce overlays @smoke',
  'motion-reduce timeline navigation @smoke',
  'grid header active focus @smoke',
  'grid toolbar active focus @smoke',
  'grid fill active focus @smoke',
  'timeline panes active focus @smoke',
  'timeline chooser active focus @smoke',
  'grid opened active @smoke',
  'timeline opened active @smoke',
  'grid opened @smoke',
  'timeline opened @smoke',
  'timeline opened mode @smoke',
  'grid opened editing @smoke',
  'grid opened reorder @smoke',
  'grid opened row calls @smoke',
  'timeline opened row calls @smoke',
  'grid horizontal row calls @smoke',
  'grid vertical row calls @smoke',
  'timeline horizontal row calls @smoke',
  'timeline vertical row calls @smoke',
  'lanes horizontal row calls @smoke',
  'lanes vertical row calls @smoke',
  'timeline selection row calls @smoke',
  'grid hover hint never blocks scrolling @smoke',
  'grid option picker interactions @smoke',
  'grid person picker interactions @smoke',
  'grid and pane outlines follow keyboard focus @smoke',
  'timeline focus outline frames the visible pane @smoke',
  'grid date range interactions @smoke',
  'grid cell ranges @smoke',
  'grid tree slot @smoke',
  'grid bulk slot @smoke',
  'grid bulk wide slot @smoke',
  'grid bulk header @smoke',
  'grid bulk range @smoke',
  'grid bulk unloaded @smoke',
  'grid bulk late answer @smoke',
  'grid bulk new result @smoke',
  'grid bulk keyboard @smoke',
  'grid bulk menu @smoke',
  'grid bulk busy @smoke',
  'timeline bulk actions @smoke',
  'grid copying @smoke',
  'grid clipboard transfers @smoke',
  'grid clipboard input @smoke',
  'grid clipboard late paste @smoke',
  'grid clipboard single fill @smoke',
  'grid clipboard resolving @smoke',
  'grid clipboard cancellation @smoke',
  'grid clipboard filling @smoke',
  'timeline dependency interactions @smoke',
  'timeline schedule dragging @smoke',
  'timeline schedule scrolling @smoke',
  'timeline schedule picking @smoke',
  'timeline schedule proposals @smoke',
  'timeline linking drag @smoke',
  'timeline linking scroll @smoke',
  'timeline linking picker @smoke',
  'timeline linking menu @smoke',
  'timeline linking refusal @smoke',
  'timeline hover card never blocks scrolling @smoke',
  'timeline hover waits for the pointer after a scroll @smoke',
]
const probes = [
  'missing font subset',
  'component interactions',
  'grid editing',
  'timeline plan gantt modes',
  'timeline people schedule tall lane',
  'timeline people schedule today presets',
  ...smokeProbes,
]
const gridStories = [
  'work-items',
  'grouped',
  'tree',
  'loading',
  'empty',
  'editable',
]
const grid = existsSync('packages/grid/package.json')
  ? [
      'grid-opened-light-comfortable-zh-CN',
      'grid-opened-dark-compact-en',
      ...gridStories.flatMap((name) =>
        cells.map((cell) => 'grid-' + name + '-' + cell),
      ),
      ...['light-comfortable-zh-CN', 'dark-compact-en'].flatMap((cell) =>
        ['some', 'all', 'narrow', 'busy'].map(
          (state) => 'grid-bulk-' + state + '-' + cell,
        ),
      ),
      ...['light-comfortable-zh-CN', 'dark-compact-en'].flatMap((cell) =>
        ['handle', 'fill', 'resolving', 'skipped'].map(
          (state) => 'grid-clipboard-' + state + '-' + cell,
        ),
      ),
      ...['light-comfortable-zh-CN', 'dark-compact-en'].flatMap((cell) =>
        ['range', 'selected-rows'].map(
          (state) => 'grid-ranges-' + state + '-' + cell,
        ),
      ),
      ...['light-comfortable-zh-CN', 'dark-compact-en'].flatMap((cell) =>
        ['saves', 'invalid', 'conflict'].map(
          (state) => 'grid-editable-' + state + '-' + cell,
        ),
      ),
      ...['light-comfortable-zh-CN', 'dark-compact-en'].flatMap((cell) =>
        ['range', 'open', 'preview', 'invalid'].map(
          (state) => 'grid-dates-' + state + '-' + cell,
        ),
      ),
      ...['light-comfortable-zh-CN', 'dark-compact-en'].flatMap((cell) =>
        ['filter', 'chips', 'searching', 'failed', 'invalid'].map(
          (state) => 'grid-pickers-' + state + '-' + cell,
        ),
      ),
    ]
  : []
const timelineStories = [
  'plan-gantt',
  'people-schedule',
  'load',
  'scales',
  'scales-year',
  'loading',
  'empty',
]
const timeline = existsSync('packages/timeline/package.json')
  ? [
      'timeline-opened-light-comfortable-zh-CN',
      'timeline-opened-dark-compact-en',
      ...timelineStories.flatMap((name) =>
        cells.map((cell) => 'timeline-' + name + '-' + cell),
      ),
      ...['light-comfortable-zh-CN', 'dark-compact-en'].flatMap((cell) =>
        ['both', 'ordinary', 'hover'].map(
          (state) => 'timeline-dependencies-' + state + '-' + cell,
        ),
      ),
      ...['light-comfortable-zh-CN', 'dark-compact-en'].flatMap((cell) =>
        ['drag', 'review', 'changes', 'failed'].map(
          (state) => 'timeline-reschedule-' + state + '-' + cell,
        ),
      ),
      ...['light-comfortable-zh-CN', 'dark-compact-en'].flatMap((cell) =>
        ['handle', 'drag', 'add', 'review'].map(
          (state) => 'timeline-linking-' + state + '-' + cell,
        ),
      ),
    ]
  : []
const baselines = engines.flatMap((engine) => [
  ...cells.flatMap((cell) =>
    ['shell', 'account'].map(
      (subject) => engine + '/' + subject + '-' + cell + '.png',
    ),
  ),
  ...[
    ...board,
    ...calendar,
    ...confirmPictures,
    ...activity,
    ...markdown,
    ...composer,
    ...textSections,
    ...metricCharts,
    ...workItems,
    ...entry,
    ...agent,
    ...workflow,
    ...toast,
    ...drawer,
    ...viewQuery,
    ...forms,
    ...appShell,
    ...choices,
    ...galleries,
    ...grid,
    ...timeline,
  ].map((name) => engine + '/' + name + '.png'),
])
function checkFiles(files) {
  const missing = baselines.filter((file) => !files.includes(file))
  assert(!missing.length, 'CI_BASELINE ' + missing.join(', '))
  assert.deepEqual(
    files.toSorted(),
    baselines.toSorted(),
    'CI_BASELINE unexpected',
  )
}
export function preflight() {
  const cwd = 'tests/browser/baselines'
  const files = globSync('**/*.png', { cwd }).map((path) =>
    path.replaceAll('\\', '/'),
  )
  checkFiles(files)
  for (const file of files) {
    const png = readFileSync(cwd + '/' + file)
    assert(
      png.length > 32 &&
        png.subarray(0, 8).toString('hex') === '89504e470d0a1a0a',
      'CI_BASELINE ' + file,
    )
  }
}
const touchProbe = 'board touch @smoke'
function plan(matrix) {
  assert(['full', 'smoke'].includes(matrix), 'CI_MATRIX mode')
  const expected = [
    'chromium/network.spec.ts/production shell requests only its closure',
    'chromium/visual.spec.ts/' + touchProbe,
  ]
  for (const engine of engines) {
    const all = matrix === 'full' || engine === 'chromium'
    if (all)
      expected.push(...shell.map((title) => engine + '/shell.spec.ts/' + title))
    if (all)
      expected.push(
        ...[
          ...probes,
          ...board,
          ...calendar,
          ...confirmPictures,
          ...activity,
          ...markdown,
          ...composer,
          ...textSections,
          ...metricCharts,
          ...workItems,
          ...entry,
          ...agent,
          ...workflow,
          ...toast,
          ...drawer,
          ...viewQuery,
          ...forms,
          ...appShell,
          ...choices,
          ...galleries,
          ...grid,
          ...timeline,
        ].map((name) => engine + '/visual.spec.ts/' + name),
      )
    else
      expected.push(
        ...smokeProbes.map((name) => engine + '/visual.spec.ts/' + name),
      )
    for (const cell of all ? cells : [smoke])
      expected.push(
        engine + '/visual.spec.ts/' + cell + (cell === smoke ? ' @smoke' : ''),
      )
  }
  return expected
}
export function eventMatrix(event, ref) {
  assert(
    ['schedule', 'workflow_dispatch', 'push', 'pull_request'].includes(event),
    'CI_EVENT name',
  )
  if (event === 'push') assert(['branch', 'tag'].includes(ref), 'CI_EVENT ref')
  // A pull request runs everything once. The merged branch only confirms it.
  return event === 'push' && ref === 'branch' ? 'smoke' : 'full'
}
function checkIds(expected, actual) {
  assert(actual.length > 0, 'CI_EMPTY report')
  assert(new Set(actual).size === actual.length, 'CI_DUPLICATE test')
  assert.deepEqual(actual.toSorted(), expected.toSorted(), 'CI_MISSING test')
}
const pairwise = new Set([
  'dark-compact-zh-CN',
  'dark-comfortable-en',
  'light-compact-en',
  'light-comfortable-zh-CN',
])
function comparisons(matrix, engine, spec) {
  if (
    spec.file !== 'visual.spec.ts' ||
    spec.title === touchProbe ||
    probes.includes(spec.title) ||
    (matrix !== 'full' && engine !== 'chromium')
  )
    return []
  if (
    board.includes(spec.title) ||
    calendar.includes(spec.title) ||
    confirmPictures.includes(spec.title) ||
    activity.includes(spec.title) ||
    markdown.includes(spec.title) ||
    composer.includes(spec.title) ||
    textSections.includes(spec.title) ||
    metricCharts.includes(spec.title) ||
    workItems.includes(spec.title) ||
    entry.includes(spec.title) ||
    agent.includes(spec.title) ||
    workflow.includes(spec.title) ||
    toast.includes(spec.title) ||
    drawer.includes(spec.title) ||
    viewQuery.includes(spec.title) ||
    forms.includes(spec.title) ||
    appShell.includes(spec.title) ||
    choices.includes(spec.title) ||
    galleries.includes(spec.title) ||
    grid.includes(spec.title) ||
    timeline.includes(spec.title)
  )
    return [engine + '/' + spec.title + '.png']
  const cell = spec.title.split(' ')[0]
  return (
    matrix === 'full' || pairwise.has(cell) ? ['shell', 'account'] : ['account']
  ).map((subject) => engine + '/' + subject + '-' + cell + '.png')
}
function flattenSpecs(suites) {
  const list = []
  function visit(suite, prefix) {
    const hasSpecs = Boolean(suite.specs?.length)
    const hasSuites = Boolean(suite.suites?.length)
    assert(hasSpecs || hasSuites, 'CI_REPORT suite')
    const nextPrefix =
      suite.title && suite.title !== suite.file
        ? prefix
          ? prefix + ' ' + suite.title
          : suite.title
        : prefix
    for (const spec of suite.specs ?? []) {
      assert(spec.file === suite.file, 'CI_REPORT spec')
      list.push({
        file: suite.file,
        spec: nextPrefix
          ? { ...spec, title: nextPrefix + ' ' + spec.title }
          : spec,
      })
    }
    for (const child of suite.suites ?? []) {
      assert(child.file === suite.file, 'CI_REPORT suite')
      visit(child, nextPrefix)
    }
  }
  for (const suite of suites) visit(suite, '')
  return list
}
export const shards = [1, 2, 3, 4, 5, 6, 7, 8]
function ids(report, shard, matrix) {
  assert.deepEqual(report.errors, [], 'CI_REPORT errors')
  assert.equal(report.config?.updateSnapshots, 'none', 'CI_REPORT snapshots')
  assert.deepEqual(
    report.config.shard,
    shard ? { current: shard, total: shards.length } : null,
    'CI_SHARD number',
  )
  const entries = []
  for (const { file, spec } of flattenSpecs(report.suites)) {
    assert(spec.ok && spec.file === file && spec.tests.length, 'CI_REPORT spec')
    for (const test of spec.tests) {
      const id = [test.projectName, spec.file, spec.title].join('/')
      assert(
        test.projectId === test.projectName && test.expectedStatus === 'passed',
        'CI_TEST ' + id,
      )
      if (shard)
        assert(
          test.status === 'expected' &&
            test.results.length === 1 &&
            test.results[0].status === 'passed' &&
            test.results[0].retry === 0 &&
            !Object.hasOwn(test.results[0], 'error') &&
            test.results[0].errors.length === 0,
          'CI_TEST ' + id,
        )
      if (shard) {
        const actual = test.annotations
          .filter((a) => a.type === 'comparison')
          .map((a) => a.description)
        assert.deepEqual(
          actual.toSorted(),
          comparisons(matrix, test.projectName, spec).sort(),
          'CI_COMPARISON ' + id,
        )
      }
      entries.push(id)
    }
  }
  assert(entries.length, 'CI_EMPTY report')
  if (shard)
    assert(
      report.stats.expected === entries.length &&
        report.stats.flaky === 0 &&
        report.stats.skipped === 0 &&
        report.stats.unexpected === 0,
      'CI_REPORT stats',
    )
  return entries
}
function listing(matrix) {
  const env = { ...process.env, MATRIX: matrix }
  delete env.SHARD_OUTPUT
  const result = JSON.parse(
    pnpm(['exec', 'playwright', 'test', '--list', '--reporter=json'], { env }),
  )
  checkIds(plan(matrix), ids(result))
  return result
}
function compare(expected, reports, matrix) {
  assert.equal(reports.length, shards.length, 'CI_SHARD count')
  checkIds(
    expected,
    reports.flatMap((r, i) => ids(r, i + 1, matrix)),
  )
}
export function verifyShards(dir, matrix) {
  listing(matrix)
  const files = globSync('*.json', { cwd: dir }).sort()
  assert.deepEqual(
    files,
    shards.map((shard) => shard + '.json'),
    'CI_SHARD files',
  )
  compare(
    plan(matrix),
    files.map((file) => JSON.parse(readFileSync(dir + '/' + file, 'utf8'))),
    matrix,
  )
  console.log('Accounted for', plan(matrix).length, 'test IDs')
}
export function fixtures() {
  checkFiles(baselines)
  assert.throws(
    () => checkFiles(baselines.slice(1)),
    /CI_BASELINE chromium\/shell-dark-compact-en.png/,
  )
  for (const [event, ref, mode] of [
    ['push', 'branch', 'smoke'],
    ['pull_request', 'branch', 'full'],
    ['push', 'tag', 'full'],
    ['schedule', 'branch', 'full'],
    ['workflow_dispatch', 'branch', 'full'],
  ])
    assert.equal(eventMatrix(event, ref), mode)
  for (const mode of ['smoke', 'full']) {
    const r = listing(mode)
    assert.throws(
      () => checkIds(plan(mode), ids({ ...r, suites: r.suites.slice(1) })),
      /CI_MISSING test/,
    )
    assert.throws(() => ids({ ...r, errors: [{}] }), /CI_REPORT errors/)
    assert.throws(() => ids({ ...r, suites: [] }), /CI_EMPTY report/)
    assert.throws(
      () =>
        ids({
          ...r,
          suites: [{ file: 'visual.spec.ts', specs: [], suites: [] }],
        }),
      /CI_REPORT suite/,
    )
    assert.throws(
      () => ids({ ...r, config: { ...r.config, updateSnapshots: 'all' } }),
      /CI_REPORT snapshots/,
    )
    const expected = plan(mode)
    const reports = shards.map((current) => ({
      errors: [],
      config: {
        updateSnapshots: 'none',
        shard: { current, total: shards.length },
      },
      stats: { expected: 0, flaky: 0, skipped: 0, unexpected: 0 },
      suites: [],
    }))
    const visual = []
    let index = 0
    for (const { file, spec } of flattenSpecs(r.suites)) {
      const report = reports[index++ % shards.length]
      report.suites.push({ file, specs: [spec] })
      for (const test of spec.tests) {
        report.stats.expected++
        test.status = 'expected'
        test.results = [{ status: 'passed', retry: 0, errors: [] }]
        const engine = test.projectName,
          cell = spec.title.split(' ')[0]
        const include =
          spec.file === 'visual.spec.ts' &&
          (mode === 'full' || engine === 'chromium')
        test.annotations = include
          ? baselines
              .filter(
                (path) =>
                  path.startsWith(engine + '/') &&
                  (path === engine + '/' + cell + '.png' ||
                    ((path.includes('/shell-') || path.includes('/account-')) &&
                      path.endsWith('-' + cell + '.png') &&
                      (mode === 'full' ||
                        path.includes('/account-') ||
                        pairwise.has(cell)))),
              )
              .map((description) => ({ type: 'comparison', description }))
          : []
        if (test.annotations.length)
          visual.push({
            test,
            report,
            id: [test.projectName, spec.file, spec.title].join('/'),
          })
      }
    }
    const shots = visual.flatMap(({ test }) =>
      test.annotations.map((a) => a.description),
    )
    assert.equal(
      shots.length,
      mode === 'full'
        ? 69 +
            3 *
              (grid.length +
                timeline.length +
                forms.length +
                appShell.length +
                choices.length +
                toast.length +
                drawer.length +
                board.length +
                calendar.length +
                confirmPictures.length +
                activity.length +
                markdown.length +
                composer.length +
                textSections.length +
                metricCharts.length +
                workItems.length +
                entry.length +
                agent.length +
                workflow.length +
                viewQuery.length)
        : 19 +
            grid.length +
            timeline.length +
            forms.length +
            appShell.length +
            choices.length +
            toast.length +
            drawer.length +
            board.length +
            calendar.length +
            confirmPictures.length +
            activity.length +
            markdown.length +
            composer.length +
            textSections.length +
            metricCharts.length +
            workItems.length +
            entry.length +
            agent.length +
            workflow.length +
            viewQuery.length,
    )
    if (mode === 'full') checkFiles(shots)
    const verify = () => compare(expected, reports, mode)
    verify()
    const [a, b] = visual.filter((v) => v.report === reports[0])
    const failAt = (id) => (e) => e.message.split('\n')[0] === id
    const original = a.test.annotations
    const other = b.test.annotations
    a.test.annotations = other
    b.test.annotations = original
    assert.throws(verify, failAt('CI_COMPARISON ' + a.id))
    b.test.annotations = other
    for (const wrong of [b.test.annotations, [], [...original, ...original]]) {
      a.test.annotations = wrong
      assert.throws(verify, failAt('CI_COMPARISON ' + a.id))
      a.test.annotations = original
      verify()
    }
    assert.throws(
      () => compare(expected, reports.slice(1), mode),
      /CI_SHARD count/,
    )
    assert.throws(
      () => compare(expected, reports.toReversed(), mode),
      /CI_SHARD number/,
    )
    reports[0].stats.flaky++
    assert.throws(verify, /CI_REPORT stats/)
    reports[0].stats.flaky--
    assert.throws(
      () => checkIds(expected, [...expected, expected[0]]),
      /CI_DUPLICATE test/,
    )
    for (const patch of [{ error: {} }, { retry: 1 }]) {
      const [result] = a.test.results
      a.test.results = [{ ...result, ...patch }]
      assert.throws(verify, failAt('CI_TEST ' + a.id))
      a.test.results = [result]
    }
    a.test.results[0].status = 'skipped'
    assert.throws(verify, failAt('CI_TEST ' + a.id))
    console.log(mode, expected.length, 'required browser cases')
  }
}
