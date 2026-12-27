import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { resolve } from 'node:path'
import { chromium } from '@playwright/test'
import { build, normalizePath } from 'vite'
import react from '@vitejs/plugin-react'
import tailwind from '@tailwindcss/vite'
import { json, read } from '../../tooling/run.mjs'
import { isTextFile, languages, textFolders } from '../../tooling/texts.mjs'

const nonce = randomUUID().slice(0, 8)
const mark = (key) => '[' + nonce + ':' + key + ']'
const messages = textFolders.flatMap((folder) =>
  Object.keys(json(folder + 'en.json')).map(mark),
)
// Preserve and verify list interpolation, including locale-specific punctuation.
const reviewers = ['gridPersonA', 'gridPersonB', 'gridAgent', 'gridPersonC']
for (const locale of languages) {
  const names = new Intl.ListFormat(locale)
  for (const participants of [
    ['avatarAlice', 'avatarBob', 'avatarAgent'],
    reviewers.slice(0, 2),
    reviewers.slice(0, 3),
    reviewers,
  ]) {
    messages.unshift(
      mark('avatarParticipants') + names.format(participants.map(mark)),
    )
  }
}
// The dot between facts is the same in every language.
messages.unshift('·')
// Assistive technology reads the names of keys in one spelling for every language.
messages.unshift('Control+K Meta+K')
const stories = Object.values(
  json('apps/storybook/storybook-static/index.json').entries,
).filter((entry) => entry.type === 'story')
assert(stories.length > 0)

const entry = normalizePath(resolve('apps/storybook/src/pseudo.tsx'))
const { output } = await build({
  root: 'apps/web',
  configFile: false,
  build: { write: false },
  plugins: [
    react(),
    tailwind(),
    {
      name: 'localization-test',
      enforce: 'pre',
      resolveId(id) {
        if (id === '/src/main.tsx') return entry
      },
      load(id) {
        if (id === entry) return read('tests/i18n/entry.tsx.txt')
        if (isTextFile(id)) {
          const keys = Object.keys(json(id))
          return JSON.stringify(
            Object.fromEntries(
              keys.map((k) => [
                k,
                mark(k) + (k === 'avatarParticipants' ? '{{names}}' : ''),
              ]),
            ),
          )
        }
      },
    },
  ],
})
const assets = new Map(
  output.map((asset) => [
    '/' + asset.fileName,
    asset.type === 'chunk' ? asset.code : asset.source,
  ]),
)

function rendered() {
  const values = []
  const text =
    /^(?:placeholder|title|label|alt|aria-(?:label|description|roledescription|placeholder|valuetext|braillelabel|brailleroledescription|colindextext|rowindextext|keyshortcuts))$/
  const refs =
    /^aria-(?:labelledby|describedby|details|errormessage|controls|flowto|owns|activedescendant)$/
  function directText(node, location) {
    if (
      node.matches('span[data-avatar-initial][translate="no"]') &&
      node.childNodes.length === 1
    )
      return
    for (const child of node.childNodes)
      if (child.nodeType === Node.TEXT_NODE) values.push([location, child.data])
  }
  function attributes(node, location, seen = new Set()) {
    if (seen.has(node)) return
    seen.add(node)
    for (const { name, value } of node.attributes) {
      const where = location + ' ' + name
      if (text.test(name)) values.push([where, value])
      if (refs.test(name))
        for (const id of value.split(/\s+/)) {
          const target = document.getElementById(id)
          if (target) {
            const path = where + ' #' + id
            for (const child of [target, ...target.querySelectorAll('*')]) {
              directText(child, path)
              attributes(child, path, seen)
            }
          }
        }
    }
  }
  for (const node of [document.body, ...document.body.querySelectorAll('*')]) {
    if (
      !node.checkVisibility({ visibilityProperty: true }) &&
      getComputedStyle(node).display !== 'contents'
    )
      continue
    const location = node.id ? '#' + node.id : node.localName
    directText(node, location + ' text')
    attributes(node, location)
    if (
      node.matches(
        'button,input[type=button],input[type=submit],input[type=reset]',
      )
    )
      values.push([location + ' value', node.value])
  }
  return values
}

// Match text by DOM identity so identical copy elsewhere is still checked.
function dataTextIds(root) {
  const ids = new Set()
  function collect(node) {
    const attrs = node.attributes ?? []
    const child =
      node.localName === 'span' &&
      node.children?.length === 1 &&
      node.children[0]
    for (let i = 0; i < attrs.length; i += 2)
      if (
        attrs[i] === 'translate' &&
        attrs[i + 1] === 'no' &&
        attrs.some(
          (name, index) => index % 2 === 0 && name === 'data-avatar-initial',
        ) &&
        child?.nodeType === 3
      )
        ids.add(child.backendNodeId)
    for (const child of node.children ?? []) collect(child)
  }
  collect(root)
  return ids
}

async function violations(page) {
  const client = await page.context().newCDPSession(page)
  const { root } = await client.send('DOM.getDocument', { depth: -1 })
  const { nodes } = await client.send('Accessibility.getFullAXTree')
  await client.detach()
  const data = dataTextIds(root)
  const staticText = new Set(
    nodes
      .filter(
        (node) =>
          node.role.value === 'StaticText' && data.has(node.backendDOMNodeId),
      )
      .map((node) => node.nodeId),
  )
  const values = await page.evaluate(rendered)
  // Resolve active cells through Chromium's name computation, including labelledby.
  const byId = new Map(nodes.map((n) => [n.backendDOMNodeId, n]))
  for (const node of nodes)
    for (const { name, value } of node.properties ?? [])
      if (name === 'activedescendant')
        for (const target of value.relatedNodes ?? []) {
          const cell = byId.get(target.backendDOMNodeId)
          assert(cell, 'Unresolved aria-activedescendant')
          values.push([
            'aria-activedescendant #' + target.idref,
            cell.name?.value ?? '',
          ])
        }
  return textViolations(nodes, staticText, values)
}

function textViolations(nodes, staticText, values) {
  const byNodeId = new Map(nodes.map((node) => [node.nodeId, node]))
  const metadata = new Set(
    'role chromeRole url level invalid focusable focused editable settable readonly required multiline multiselectable orientation hasPopup autocomplete checked pressed expanded selected live relevant atomic busy hidden disabled modal'.split(
      ' ',
    ),
  )
  const fragments = new Map()
  for (const node of nodes) {
    if (
      staticText.has(node.nodeId) ||
      (node.role.value === 'InlineTextBox' && staticText.has(node.parentId))
    )
      continue
    const check = (key, field) => {
      const value = field?.value
      const location = 'AX ' + node.role.value + ' ' + key
      for (const target of field?.relatedNodes ?? [])
        if (typeof target.text === 'string')
          values.push([location + ' reference', target.text])
      if (
        metadata.has(key) ||
        typeof value !== 'string' ||
        ['idref', 'idrefList'].includes(field.type) ||
        // Chromium repeats the number of a native range here. Its spoken text is
        // read from the attribute above.
        (node.role.value === 'slider' &&
          key === 'valuetext' &&
          value === String(node.value?.value))
      )
        return
      if (node.role.value === 'InlineTextBox' && key === 'name') {
        if (!fragments.has(node.parentId)) fragments.set(node.parentId, [])
        fragments.get(node.parentId).push(value)
      } else values.push([location, value])
    }
    for (const [name, field] of Object.entries(node)) check(name, field)
    for (const { name, value } of node.properties ?? []) check(name, value)
  }
  for (const [parentId, parts] of fragments) {
    const parent = byNodeId.get(parentId)
    const full = parent?.role.value === 'StaticText' && parent.name?.value
    let value = ''
    for (let i = 0; i < parts.length; i++) {
      let fragment = parts[i]
      // Chromium can put the ellipsis in its own box after the clipped prefix.
      if (parts[i + 1] === '…' && fragment !== full) fragment += parts[++i]
      if (
        fragment.endsWith('…') &&
        typeof full === 'string' &&
        full.startsWith(fragment.slice(0, -1))
      )
        continue
      // Reassemble soft-wrapped fragments before checking the translation marker.
      value += fragment
    }
    values.push(['AX InlineTextBox name', value])
  }
  assert(
    values.some(([, v]) => v.trim()),
    'No rendered messages',
  )
  return values
    .filter(([, value]) =>
      messages
        .reduce((rest, token) => rest.replaceAll(token, ''), value)
        .trim(),
    )
    .map(([where]) => 'I18N-RUNTIME ' + where)
    .sort()
}

function clippedText(name, ...parts) {
  const nodes = [
    { nodeId: '1', role: { value: 'StaticText' }, name: { value: name } },
    ...parts.map((value) => ({
      parentId: '1',
      role: { value: 'InlineTextBox' },
      name: { value },
    })),
  ]
  return textViolations(nodes, new Set(), [])
}

const translated = mark('title')
const prefix = translated.slice(0, 5)
assert.deepEqual(clippedText(translated, translated, prefix, '…'), [])
assert.deepEqual(clippedText(translated, prefix + '…'), [])
assert.deepEqual(clippedText('Save', 'Sa…'), [
  'I18N-RUNTIME AX StaticText name',
])
assert.deepEqual(clippedText(translated, 'Sa…'), [
  'I18N-RUNTIME AX InlineTextBox name',
])
assert.deepEqual(clippedText(translated, prefix, translated.slice(5)), [])

const origin = 'http://127.0.0.1'
const browser = await chromium.launch()
try {
  const page = await browser.newPage({
    baseURL: origin,
    serviceWorkers: 'block',
  })
  const errors = []
  page.on('pageerror', (e) => errors.push(e))
  let locale = 'en'
  let session = 200
  let found = true
  // The names of the server are marked as well, so only untranslated text is left.
  const project = { id: 'test', name: mark('shellProjects'), spaceId: 'demo' }
  const panorama = {
    id: 'roadmap',
    name: mark('panoShared'),
    visibility: 'shared',
    accessMode: 'space',
    revision: 'a'.repeat(64),
    spaceId: project.spaceId,
    canManageAccess: true,
    canEdit: true,
    canDelete: true,
  }
  const mainView = {
    id: 'main',
    name: mark('savedViews'),
    typeId: 'story',
    mode: 'list',
    visibility: 'shared',
    accessMode: 'project',
    criteriaAudience: 'view_readers',
    descending: false,
    filter: { property: 'status', operator: 'any_of', value: ['open'] },
    quickFilters: [
      {
        id: 'mine',
        name: mark('brand'),
        filter: {
          property: 'assignee',
          operator: 'any_of',
          includeCurrentMember: true,
        },
      },
    ],
    revision: 'a'.repeat(64),
    lifecycleRevision: 'b'.repeat(64),
    canQuery: true,
    canEdit: true,
    canDelete: true,
    canReplaceCriteria: true,
    canManageAccess: true,
  }
  const recordId = '01981f3e-7b52-7d3a-9c41-3f2b6a1d5e90'
  const recordPath = '/open/v1/projects/test/records/' + recordId
  const archivedId = recordId.replace(/.$/, '3')
  const archivedPath = '/open/v1/projects/test/records/' + archivedId
  const boardId = recordId.replace(/.$/, '8')
  const boardPath = '/open/v1/metric-boards/' + boardId
  const metricBoard = {
    id: boardId,
    spaceId: 'demo',
    projectId: 'test',
    name: mark('mbName'),
    accessMode: 'restricted',
    canEdit: true,
    canDelete: true,
    canManageAccess: true,
    revision: 1,
  }
  const sprintId = recordId.replace(/.$/, '7')
  const sprintPath = '/open/v1/projects/test/records/' + sprintId
  const workflow = {
    initialStatusId: 'open',
    statuses: [{ id: 'open', name: mark('title'), category: 'todo' }],
    transitions: [],
  }
  const storyFlow = {
    ...workflow,
    statuses: [
      ...workflow.statuses,
      { id: 'closed', name: mark('bulkMark'), category: 'done' },
    ],
    transitions: [{ from: 'open', to: 'closed' }],
  }
  const otherId = recordId.replace(/.$/, '1')
  // The day of the app is that of the person, not that of UTC.
  const today = new Intl.DateTimeFormat('sv-SE').format(new Date())
  // DateField shows today's ISO date by default in the log work time dialog.
  messages.unshift(today)
  const moment = '2020-03-05T12:00:00Z'
  const handovers = '/open/v1/projects/test/member-handovers'
  const handover = {
    id: recordId.replace(/.$/, '7'),
    action: 'update',
    handover: true,
    status: 'queued',
    totalItems: 2,
    changedItems: 0,
    rejectedItems: 0,
    createdAt: moment,
    expiresAt: '2020-03-06T12:00:00Z',
  }
  const imports = '/open/v1/projects/test/record-imports'
  const upload = {
    id: recordId.replace(/.$/, '8'),
    projectId: 'test',
    typeId: 'story',
    mode: 'create',
    fileName: mark('fileList') + '.csv',
    sourceFormat: 'ones',
    fileFormat: 'csv',
    headerMode: 'name',
    headerRows: 1,
    columns: [
      {
        index: 0,
        rawHeader: mark('title'),
        target: '__title',
        status: 'matched',
      },
    ],
    mappingRevision: 1,
    status: 'pending',
    totalRows: 2,
    validRows: 0,
    errorRows: 0,
    failedRows: 0,
    createdRows: 0,
    updatedRows: 0,
    skippedRows: 0,
    unchangedRows: 0,
    createdAt: moment,
    updatedAt: moment,
    expiresAt: '2020-03-12T12:00:00Z',
  }
  const importPath = imports + '/' + upload.id
  const importing = {
    ...upload,
    status: 'running',
    validRows: 2,
    createdRows: 1,
  }
  messages.unshift(upload.fileName)
  const file = {
    id: '01981f3e-7b52-7d3a-9c41-3f2b6a1d5f01',
    fieldId: 'contracts',
    fileName: mark('fileList'),
    sizeBytes: 1200,
    contentType: 'text/csv',
    uploadedAt: moment,
  }
  const image = {
    ...file,
    id: file.id.replace(/.$/, '2'),
    fileName: mark('itemsNotMoved'),
    contentType: 'image/png',
  }
  const comment = {
    id: '01981f3e-7b52-7d3a-9c41-3f2b6a1d5e91',
    recordId,
    body: mark('modules'),
    authorMemberId: 'maya',
    revision: 1,
    createdAt: moment,
    updatedAt: moment,
    mentionMemberIds: [],
    files: [
      { id: file.id, name: file.fileName, size: 1200, contentType: 'text/csv' },
    ],
    reactions: [
      { key: 'heart', count: 1, reactedByMe: true, memberIds: ['maya'] },
    ],
  }
  const earlier = moment.slice(0, 10)
  const assignment = {
    project,
    record: {
      id: otherId,
      typeId: 'story',
      title: mark('modules'),
      status: 'open',
      values: {},
      assigneeIds: ['maya'],
      hasNewWorkflowVersion: false,
      revision: '1'.repeat(64),
    },
    typeName: mark('title'),
    reasons: [{ kind: 'assignee', dueDate: today }],
    dueDate: today,
  }
  const review = {
    ...assignment,
    record: {
      ...assignment.record,
      id: recordId,
      title: mark('project'),
      assigneeIds: [],
      hasNodeFlow: true,
    },
    reasons: [
      {
        kind: 'node',
        nodeId: 'draft',
        nodeName: mark('title'),
        dueDate: earlier,
        handlingState: 'waiting_for_others',
      },
      {
        kind: 'node',
        nodeId: 'review',
        nodeName: mark('brand'),
        dueDate: today,
      },
      { kind: 'node', nodeId: 'copy', nodeName: mark('modules') },
    ],
    statusName: mark('brand'),
    statusCategory: 'in_progress',
    statusColor: 'purple',
    dueDate: earlier,
  }
  const finished = {
    ...assignment,
    record: {
      ...assignment.record,
      id: recordId.replace(/.$/, '2'),
      status: 'closed',
    },
    statusCategory: 'done',
    statusName: mark('mineFinished'),
  }
  function myTimeAnswer(params) {
    const workDate = params.get('startDate')
    const empty = timeState === 'empty'
    const minutes = empty ? 0 : 600
    return {
      json: {
        startDate: workDate,
        endDate: workDate,
        calendarRevision: 1,
        standardDailyMinutes: 480,
        totalActualMinutes: minutes,
        totalStandardMinutes: 480,
        totalAvailableMinutes: 240,
        availableSaturationPercent: '250',
        entryCount: 1,
        days: [
          {
            workDate,
            working: true,
            actualMinutes: minutes,
            standardMinutes: 480,
            availableMinutes: 240,
            entryCount: 1,
          },
        ],
        items: empty
          ? []
          : [
              {
                id: recordId,
                projectId: 'test',
                projectName: mark('project'),
                recordId,
                recordTitle: mark('title'),
                nodeId: 'review',
                memberId: 'maya',
                workDate,
                minutes,
                revision: 1,
                createdAt: workDate + 'T09:00:00Z',
                updatedAt: workDate + 'T09:00:00Z',
              },
            ],
      },
    }
  }
  let timeState = 'ready'
  let workState = 'ready'
  let waitForWork
  let waitForPreview
  function myWorkAnswer(params) {
    if (workState === 'failed')
      return { status: 503, json: { code: 'busy', message: '' } }
    const summary = {
      waitingForMe: 1,
      inProgress: 1,
      waitingForOthers: 1,
      pendingExecution: 1,
      frozen: 1,
    }
    if (workState === 'empty') return { json: { items: [], summary } }
    const rest =
      params.get('includeCompleted') === 'true'
        ? [assignment, finished]
        : [assignment]
    if (params.get('sort') === 'project')
      return { json: { items: [review, ...rest], summary } }
    if (params.has('cursor')) return { json: { items: rest } }
    return {
      json: {
        items: [review],
        nextCursor: 'next',
        dueDates: [
          { dueDate: earlier, count: 1 },
          { dueDate: today, count: rest.length },
        ],
        summary,
      },
    }
  }
  const sprint = {
    id: sprintId,
    title: mark('shellProjects'),
    typeId: 'sprint',
    state: 'active',
    startDate: earlier,
    dueDate: today,
    itemCount: 1,
    completedItemCount: 0,
    estimateMinutes: 60,
    completedEstimateMinutes: 0,
  }
  const inSprint = { itemCount: 1, estimateMinutes: 60 }
  const sprintReport = {
    sprint,
    committed: inSprint,
    added: inSprint,
    removed: inSprint,
    completed: inSprint,
    incomplete: inSprint,
    items: ['todo', 'done', 'terminated', 'removed'].map((state, index) => ({
      id: recordId.replace(/.$/, String(index)),
      title: mark('modules'),
      typeId: 'story',
      status: 'open',
      statusCategory: state === 'removed' ? 'todo' : state,
      estimateMinutes: 60,
      scope: state === 'removed' ? state : 'added',
      completed: state === 'done',
    })),
    dailyTrend: [
      { date: earlier, inScope: 1, added: 0, removed: 0 },
      { date: today, inScope: 1, remaining: 1, added: 0, removed: 0 },
    ],
    historyComplete: false,
  }
  const notice = {
    actionable: false,
    mergeCount: 1,
    createdAt: moment,
    latestAt: moment,
  }
  const connectionId = randomUUID()
  const group = {
    id: 'reviewers',
    name: mark('title'),
    active: true,
    revision: 1,
    spaceId: 'demo',
  }
  const department = { id: randomUUID(), name: mark('project') }
  const places = {
    '/open/v1/me/notification-preferences': {
      revision: 0,
      mutedKinds: [],
      mutedProjectIds: [],
      email: { mode: 'off', kinds: [], timeZone: 'UTC', dailyHour: 9 },
    },
    '/open/v1/me/sessions': {
      items: [true, false].map((current) => ({
        id: randomUUID(),
        method: 'password',
        current,
        signedInAt: moment,
        expiresAt: new Date(Date.now() + 8 * 3_600_000).toISOString(),
      })),
    },
    '/open/v1/me/identity-links': {
      items: [
        { connectionId, connectionName: mark('brand'), linkedAt: moment },
      ],
    },
    '/open/v1/auth/methods': {
      password: true,
      tenantName: mark('brand'),
      connections: [
        { id: connectionId, name: mark('brand') },
        { id: randomUUID(), name: mark('project') },
      ],
    },
    '/open/v1/applications': { items: [] },
    '/open/v1/application-installations': { items: [] },
    '/open/v1/planning-teams': { items: [] },
    '/open/v1/holiday-calendars': { calendars: [] },
    '/open/v1/tenant/work-calendar': {
      revision: 0,
      workingWeekdays: [1, 2, 3, 4, 5],
      standardDailyMinutes: 480,
      canEdit: true,
    },
    '/open/v1/tenant/members/maya/work-time': {
      memberId: 'maya',
      revision: 0,
      absences: [],
    },
    '/open/v1/tenant/invitations': { items: [] },
    '/open/v1/tenant/organization-directory': {
      revision: 1,
      departments: [
        { ...department, key: 'design', active: true, memberIds: [] },
      ],
      reportingLines: [],
    },
    '/open/v1/tenant/members': {
      items: [
        {
          id: 'maya',
          kind: 'human',
          name: mark('brand'),
          active: true,
          status: 'active',
          tenantRole: 'owner',
          login: mark('directoryLogin'),
          loginActivated: true,
          lastLoginAt: null,
        },
        {
          id: 'bot',
          kind: 'agent',
          name: mark('project'),
          active: true,
          status: 'active',
          tenantRole: 'member',
          login: null,
          loginActivated: false,
          lastLoginAt: null,
        },
      ],
    },
    '/open/v1/spaces': {
      items: [{ id: 'demo', name: mark('brand'), role: 'admin' }],
    },
    '/open/v1/projects': { items: [project] },
    '/open/v1/templates': {
      items: [
        {
          id: 'content',
          name: mark('project'),
          description: mark('modules'),
          revision: 1,
          sampleDataAvailable: true,
        },
      ],
    },
    '/open/v1/me/notifications/unread-count': { unreadCount: 0 },
    '/open/v1/me/recent-items': { items: [] },
    '/open/v1/search': {
      groups: [
        {
          category: 'work_items',
          items: [
            {
              id: recordId,
              kind: 'work_item',
              projectId: 'test',
              spaceId: 'demo',
              apiPath: recordPath,
              displayCode: mark('modules'),
              title: mark('title'),
              createdAt: moment,
              updatedAt: moment,
              matchedScopes: ['title'],
              snippet: { text: mark('title'), highlights: [] },
            },
          ],
          nextCursor: 'next',
        },
        {
          category: 'projects',
          items: [
            {
              id: 'test',
              kind: 'project',
              projectId: 'test',
              spaceId: 'demo',
              apiPath: '/open/v1/projects/test/workspace',
              title: mark('title'),
              createdAt: moment,
              updatedAt: moment,
              matchedScopes: [],
              snippet: { text: '', highlights: [] },
            },
          ],
        },
      ],
    },
    '/open/v1/me/notifications': {
      items: [
        {
          ...notice,
          id: '01981f3e-0000-7d3a-9c41-000000000001',
          kind: 'space_access_review',
          spaceId: 'demo',
          requestId: '01981f3e-0000-7d3a-9c41-000000000002',
          status: 'pending',
        },
        {
          ...notice,
          id: '01981f3e-0000-7d3a-9c41-000000000003',
          kind: 'agent_completed',
          projectId: 'test',
          recordId,
          runId: '01981f3e-0000-7d3a-9c41-000000000004',
          activitySeq: 1,
          content: { title: mark('title'), workItem: { title: mark('title') } },
          readAt: moment,
        },
        {
          ...notice,
          id: '01981f3e-0000-7d3a-9c41-000000000005',
          kind: 'work_item_due',
          projectId: 'test',
          recordId,
          content: {
            title: mark('title'),
            workItem: { title: mark('title'), displayCode: mark('brand') },
            node: {
              nodeId: 'review',
              nodeName: mark('project'),
              nodeAttempt: 1,
            },
            due: { phase: 'overdue', dueDate: '2020-03-04' },
          },
          readAt: moment,
        },
        {
          ...notice,
          id: '01981f3e-0000-7d3a-9c41-000000000006',
          kind: 'record_import_completed',
          projectId: 'test',
          eventType: 'work_item.import_completed',
          importId: '01981f3e-0000-7d3a-9c41-000000000007',
          status: 'partially_succeeded',
          content: {
            title: mark('title'),
            importResult: {
              fileName: mark('title'),
              totalRows: 6,
              createdRows: 3,
              failedRows: 2,
              skippedRows: 1,
            },
          },
          readAt: moment,
        },
      ],
      unreadCount: 0,
    },
    '/open/v1/spaces/demo/access-policy': {
      revision: 0,
      approverMemberIds: ['maya'],
    },
    '/open/v1/projects/test/notification-channels': {
      items: [
        {
          id: '01981f3e-7b52-7d3a-9c41-3f2b6a1d5e90',
          kind: 'webhook',
          name: mark('brand'),
        },
      ],
    },
    '/open/v1/projects/test/automation-rules': { items: [] },
    '/open/v1/projects/test/automation-executors': {
      items: [{ id: 'runner', name: mark('brand'), automationAssign: true }],
    },
    '/open/v1/projects/test/automation-templates': {
      configRevision: 2,
      items: [
        {
          id: 'preset',
          name: mark('brand'),
          trigger: { eventType: 'work_item.created', typeId: 'story' },
          actions: [{ kind: 'set_dates', dueDate: 'today' }],
        },
      ],
    },
    '/open/v1/projects/test/settings': {
      projectId: 'test',
      name: project.name,
      accessRequestsEnabled: true,
    },
    '/open/v1/spaces/demo/access-requests': {
      items: [
        {
          id: 'apply',
          applicantMemberId: 'noor',
          applicantName: mark('project'),
          reason: mark('title'),
          createdAt: moment,
          status: 'pending',
        },
      ],
    },
    '/open/v1/projects/test/access-requests': {
      items: [
        {
          id: 'apply',
          applicantMemberId: 'noor',
          applicantName: mark('brand'),
          reason: mark('title'),
          createdAt: moment,
          status: 'pending',
          requestedRole: 'editor',
          revision: 1,
        },
      ],
    },
    '/open/v1/spaces/demo/access-availability': {
      spaceName: mark('brand'),
      member: true,
      canRequest: false,
    },
    '/open/v1/projects/test/access-availability': {
      projectName: project.name,
      member: true,
      canRequest: false,
    },
    '/open/v1/spaces/join/access-availability': {
      spaceName: mark('brand'),
      member: false,
      canRequest: true,
    },
    '/open/v1/spaces/join/access-requests': { items: [] },
    '/open/v1/spaces/demo/members': {
      items: [
        {
          id: 'maya',
          name: mark('brand'),
          role: 'admin',
          kind: 'human',
          disabled: false,
        },
      ],
    },
    '/open/v1/spaces/demo/member-candidates': {
      items: [{ id: 'noor', name: mark('project'), kind: 'agent' }],
    },
    '/open/v1/spaces/demo/notification-channels': { items: [] },
    '/open/v1/spaces/demo/user-groups': {
      systemGroups: [
        {
          id: 'admin',
          name: mark('groupAdmins'),
          memberIds: ['maya'],
          departmentIds: [department.id],
          departments: [department],
        },
        { id: 'member', name: mark('members'), memberIds: ['maya'] },
      ],
      customGroups: [{ ...group, memberCount: 1 }],
      departmentGrantRevision: 1,
    },
    '/open/v1/spaces/demo/user-groups/reviewers': {
      ...group,
      memberIds: ['maya'],
      departmentIds: [department.id],
      departments: [department],
    },
    '/open/v1/spaces/demo/system-user-group-departments': {
      revision: 1,
      adminDepartmentIds: [department.id],
      memberDepartmentIds: [],
    },
    '/open/v1/spaces/demo/permission-groups/reviewers/usage': {
      groupId: group.id,
      active: true,
      items: [
        {
          id: project.id,
          name: project.name,
          kind: 'project',
          state: 'published',
          revision: 1,
          references: [
            {
              targetKind: 'module',
              targetId: 'story',
              targetName: mark('modules'),
              permission: 'module_visibility',
            },
          ],
        },
      ],
    },
    '/open/v1/projects/test/permission-groups': {
      items: [
        group,
        { id: 'leads', name: mark('brand'), active: false, revision: 2 },
      ],
    },
    '/open/v1/spaces/demo/settings': {
      spaceId: 'demo',
      name: mark('brand'),
      iconKey: 'shapes',
      baseTimeZone: mark('settingsTimeZone'),
      showLateNodes: false,
      revision: 1,
    },
    '/open/v1/spaces/demo/audit': {
      items: [
        {
          id: 'e1',
          type: 'space.membership_updated',
          occurredAt: moment,
          actor: { kind: 'member', memberId: 'maya', name: mark('brand') },
          resource: { type: 'space_member', id: 'maya' },
        },
      ],
    },
    '/open/v1/spaces/demo/audit/e1': {
      id: 'e1',
      type: 'space.membership_updated',
      occurredAt: moment,
      actor: { kind: 'member', memberId: 'maya', name: mark('brand') },
      resource: { type: 'space_member', id: 'maya' },
      details: {
        memberId: 'maya',
        action: 'role_changed',
        previousRole: 'member',
        role: 'admin',
      },
    },
    '/open/v1/spaces/demo/lifecycle': {
      id: 'demo',
      name: mark('brand'),
      revision: 1,
    },
    '/open/v1/panorama-views': { items: [panorama] },
    '/open/v1/panorama-views/roadmap': {
      ...panorama,
      sources: [{ projectId: project.id, typeId: 'story' }],
    },
    '/open/v1/panorama-views/roadmap/records:query': {
      viewRevision: 'b'.repeat(64),
      items: [],
    },
    '/open/v1/spaces/demo/panorama-view-recycle-bin': { items: [] },
    '/open/v1/spaces/recycle-bin': {
      items: [
        {
          id: 'archived-space',
          name: mark('brand'),
          revision: 2,
          deletedAt: moment,
        },
      ],
    },
    '/open/v1/projects/test/lifecycle': {
      id: 'test',
      spaceId: 'demo',
      name: mark('shellProjects'),
      revision: 1,
    },
    '/open/v1/projects/recycle-bin': {
      items: [
        {
          id: 'archived-project',
          spaceId: 'demo',
          name: mark('shellProjects'),
          revision: 2,
          deletedAt: moment,
        },
      ],
    },
    '/open/v1/spaces/demo/workload-timeline:query': {
      members: [
        {
          memberId: 'maya',
          name: mark('brand'),
          scheduledCount: 1,
          scheduledWorkItemCount: 1,
          incompleteCount: 0,
          unscheduledCount: 1,
          allocatedMinutes: '90',
          dailyMinutes: [600],
        },
      ],
      items: [[{ startDate: today, dueDate: today }], []].map((segments) => ({
        memberId: 'maya',
        projectId: 'test',
        projectName: mark('shellProjects'),
        recordId,
        recordTitle: mark('modules'),
        recordTypeId: 'story',
        recordTypeName: mark('modules'),
        parentRecordId: recordId,
        kind: 'work_item',
        name: mark('modules'),
        status: 'open',
        statusCategory: 'todo',
        scheduleStatus: segments.length > 0 ? 'scheduled' : 'unscheduled',
        segments,
      })),
      days: [{ date: today, working: true, availableMinutes: 480 }],
    },
    '/open/v1/projects/test/workspace': {
      project,
      configRevision: 1,
      role: 'admin',
      types: [
        {
          id: 'story',
          name: mark('modules'),
          isTask: false,
          actionPolicy: { teamWorkTime: { projectEditors: true } },
          fields: [
            { id: 'reviewer', name: mark('brand'), kind: 'member' },
            { id: 'effort', name: mark('space'), kind: 'number' },
            { id: 'urgent', name: mark('project'), kind: 'boolean' },
          ],
          workflow: storyFlow,
        },
        {
          id: 'sprint',
          name: mark('modules'),
          isTask: false,
          sprint: { itemRelationIds: ['modules'] },
          fields: [],
          workflow,
        },
      ],
      modules: [{ id: 'story', typeId: 'story', name: mark('requirement') }],
      relations: ['modules', 'shellProjects'].map((name) => ({
        id: name,
        name: mark(name),
        reverseName: mark(name),
        sourceTypeId: 'story',
        targetTypeId: 'story',
      })),
    },
    '/open/v1/projects/test/metric-boards': { items: [metricBoard] },
    [boardPath]: metricBoard,
    [boardPath + '/charts']: { items: [] },
    '/open/v1/projects/test/sprints': { items: [sprint] },
    [sprintPath + '/sprint-report']: sprintReport,
    '/open/v1/projects/test/views': { items: [mainView] },
    '/open/v1/projects/test/views/main': mainView,
    '/open/v1/projects/test/record-exports': { items: [] },
    [importPath + ':preview']: {
      importId: upload.id,
      configRevision: 1,
      mappingRevision: 1,
      totalRows: 2,
      creatableRows: 2,
      updatableRows: 0,
      unchangedRows: 0,
      errorRows: 0,
      columns: upload.columns,
      columnErrors: [],
      rowErrors: [],
      previewHash: 'a'.repeat(64),
    },
    [importPath]: importing,
    '/open/v1/projects/test/records:query': {
      items: [
        {
          id: recordId,
          typeId: 'story',
          title: mark('modules'),
          status: 'open',
          statusName: mark('title'),
          statusCategory: 'todo',
          createdAt: '2026-12-01T00:00:00Z',
          childCount: 0,
          hasNewWorkflowVersion: false,
          values: { reviewer: 'maya', urgent: true },
          assigneeIds: [],
          canEdit: true,
          revision: '1'.repeat(64),
        },
      ],
      total: 1,
      configRevision: 1,
    },
    '/open/v1/projects/test/record-batches': { items: [] },
    '/open/v1/projects/test/records:select': {
      items: [{ id: recordId, revision: '1'.repeat(64) }],
      configRevision: 1,
      total: 1,
    },
    '/open/v1/projects/test/records:capabilities': {
      configRevision: 1,
      items: [
        {
          id: recordId,
          actions: ['update', 'batchUpdate', 'archive', 'transition'],
          writableFieldIds: ['reviewer', 'urgent', 'effort'],
        },
      ],
    },
    '/open/v1/projects/test/records/batch-transition:targets': {
      configRevision: 1,
      items: [
        {
          id: recordId,
          status: 'open',
          batchAllowed: true,
          targets: [{ status: 'closed', allowed: true }],
        },
      ],
    },
    '/open/v1/projects/test/records:group': {
      groups: [
        { key: 'true', count: 1 },
        { key: 'false', count: 2 },
      ],
      total: 4,
      unreadable: 1,
      configRevision: 1,
    },
    '/open/v1/projects/test/members': {
      items: [
        {
          id: 'maya',
          name: mark('brand'),
          role: 'editor',
          kind: 'human',
          disabled: false,
        },
        {
          id: 'bot',
          name: mark('project'),
          role: 'viewer',
          kind: 'agent',
          disabled: true,
        },
      ],
    },
    [handovers + ':preview']: {
      assigneeItems: 2,
      roleItems: 1,
      nodeOwnerItems: 1,
      soleActiveNodeItems: 1,
      hiddenItems: 2,
      blockedItems: 1,
      eligibleItems: 2,
      rejections: [
        { id: recordId, code: 'record_frozen', message: 'SERVER_ONLY' },
      ],
      previewHash: 'a'.repeat(64),
    },
    ['/open/v1/projects/test/record-batches/' + handover.id]: {
      ...handover,
      status: 'completed',
      changedItems: handover.totalItems,
      finishedAt: moment,
    },
    '/open/v1/projects/test/definition-releases': {
      items: [
        { revision: 2, isCurrent: true, publishedAt: '2026-12-02T00:00:00Z' },
        {
          revision: 1,
          isCurrent: false,
          publishedAt: '2026-12-01T00:00:00Z',
          workflowUpgradeState: 'finished',
        },
      ],
    },
    '/open/v1/projects/test/definition-releases/1/workflow-upgrade': {
      state: 'finished',
      upgraded: 2,
      needsConfirmation: 1,
    },
    '/open/v1/projects/test/definition-releases:compare': {
      changes: [
        { kind: 'field', id: 'size', name: mark('title'), action: 'added' },
      ],
    },
    '/open/v1/projects/test/definition-releases/2': {
      revision: 2,
      configuration: {
        types: [],
        fields: [],
        roles: [],
        relations: [],
        workflows: [],
        forms: [],
      },
    },
    '/open/v1/projects/test/configuration': {
      revision: 1,
      modules: [
        {
          id: 'story',
          typeId: 'story',
          name: mark('modules'),
          hidden: true,
          visibleGroupIds: ['leads'],
        },
      ],
    },
    '/open/v1/projects/test/business-lines': {
      revision: 1,
      items: [
        {
          id: 'team',
          name: mark('project'),
          position: 0,
          active: true,
          effectiveActive: true,
          routingKey: 'core',
        },
      ],
    },
    '/open/v1/projects/test/definition-draft': {
      revision: 1,
      baseProjectRevision: 1,
      configuration: {
        types: [
          {
            id: 'story',
            key: 'story',
            name: mark('modules'),
            fieldBindings: [{ fieldId: 'size' }],
            roleIds: [],
            workflowIds: ['flow'],
            defaultWorkflowId: 'flow',
          },
        ],
        fields: [
          {
            id: 'size',
            key: 'size',
            name: mark('title'),
            kind: 'select',
            options: [{ id: 'small', label: mark('brand') }],
          },
        ],
        workflows: [
          {
            id: 'flow',
            key: 'flow',
            name: mark('brand'),
            initialStatusId: 'open',
            statuses: [{ id: 'open', name: mark('title'), category: 'todo' }],
            transitions: [],
          },
          {
            id: 'steps',
            key: 'steps',
            name: mark('modules'),
            initialStatusId: 'open',
            statuses: [{ id: 'open', name: mark('title'), category: 'todo' }],
            transitions: [],
            nodeFlow: {
              startNodeId: 'one',
              inProgressStatusId: 'open',
              completedStatusId: 'open',
              nodes: ['one', 'two', 'three', 'four'].map((id) => ({
                id,
                name: mark('title'),
                // The first one ends with a review that rules decide.
                ...(id === 'one' && {
                  completion: 'all',
                  roleIds: ['owner'],
                  conclusion: {
                    options: ['passed', 'failed'].map((outcome) => ({
                      id: outcome,
                      name: mark(outcome === 'passed' ? 'title' : 'brand'),
                      outcome,
                    })),
                    overall: 'rule',
                    rules: [
                      {
                        comparison: 'veto',
                        whenOptionIds: ['passed'],
                        optionId: 'passed',
                      },
                    ],
                    fallbackOptionId: 'failed',
                  },
                }),
              })),
              edges: [
                {
                  from: 'one',
                  to: 'two',
                  condition: { fieldId: 'gone', equals: true },
                },
                { from: 'one', to: 'three', conclusionIds: ['passed'] },
                { from: 'one', to: 'four', otherwise: true },
              ],
            },
          },
        ],
        roles: [
          { id: 'owner', key: 'owner', name: mark('brand'), multiple: true },
        ],
        relations: [],
        forms: [],
      },
    },
    '/open/v1/projects/test/definition-draft:preview': {
      draftRevision: 1,
      baseProjectRevision: 1,
      canPublish: false,
      changes: [
        { kind: 'field', id: 'size', name: mark('title'), action: 'added' },
      ],
      affectedTypes: [
        { typeId: 'story', activeRecordCount: 2, archivedRecordCount: 0 },
      ],
      issues: [{ code: 'unknown' }],
    },
    [recordPath]: {
      id: recordId,
      hasNewWorkflowVersion: false,
      typeId: 'story',
      title: [mark('shellProjects'), mark('modules')].join(' '),
      status: 'open',
      values: { reviewer: 'maya', contracts: [file.id, image.id] },
      assigneeIds: [],
      roleDefinitions: [{ id: 'owner', name: mark('brand') }],
      hasNodeFlow: true,
      workflow,
      revision: '1'.repeat(64),
    },
    '/open/v1/projects/test/record-types/sprint/create-form': {
      typeId: 'sprint',
      context: 'create',
      configRevision: 1,
      requiredRoleIds: [],
      canAssignRoles: true,
      fields: [
        {
          id: 'goal',
          key: 'goal',
          name: mark('space'),
          kind: 'text',
          required: true,
          readOnly: false,
        },
      ],
    },
    '/open/v1/projects/other/record-schema': {
      configRevision: 1,
      types: [
        {
          id: 'story',
          key: 'story',
          name: mark('modules'),
          isTask: false,
          visibility: 'project',
          fields: [],
          workflows: [],
        },
      ],
      relations: [],
    },
    '/open/v1/projects/test/record-types/story/create-form': {
      typeId: 'story',
      context: 'create',
      configRevision: 1,
      requiredRoleIds: [],
      canAssignRoles: false,
      fields: [],
    },
    '/open/v1/projects/other/record-types/story/create-form': {
      typeId: 'story',
      context: 'create',
      configRevision: 1,
      requiredRoleIds: [],
      canAssignRoles: false,
      fields: [],
    },
    [recordPath + ':preview-move']: {
      canMove: false,
      targetType: { id: 'story', key: 'story', name: mark('modules') },
      mappedFields: [{ sourceFieldId: 'reviewer', targetFieldId: null }],
      droppedFieldIds: ['reviewer'],
      droppedOptions: [],
      missingFieldIds: [],
      droppedMemberIds: [],
      staysBehind: {
        relationCount: 1,
        workTimeEntryCount: 0,
        hasPlan: false,
        fileCount: 0,
        omittedCommentCount: 0,
      },
      blockers: [{ code: 'record_move_active_sprint', message: 'raw' }],
    },
    [recordPath + ':preview-type-change']: {
      action: 'blocked',
      targetWorkflowId: 'flow',
      targetStatusId: 'open',
      availableWorkflows: [
        { id: 'flow', name: mark('modules') },
        { id: 'other', name: mark('space') },
      ],
      availableStatuses: [
        { id: 'open', name: mark('modules'), category: 'todo' },
        { id: 'done', name: mark('space'), category: 'done' },
      ],
      fields: [
        { sourceFieldId: 'reviewer', targetFieldId: 'goal' },
        { sourceFieldId: 'deputy', targetFieldId: null },
      ],
      missingFieldIds: ['goal'],
      droppedLinks: [{ relationId: 'modules', count: 2 }],
      issues: [{ code: 'record_type_change_has_plan', message: 'raw' }],
    },
    [recordPath + '/detail-form']: {
      typeId: 'story',
      recordRevision: '1'.repeat(64),
      context: 'detail',
      configRevision: 1,
      requiredRoleIds: [],
      followed: true,
      followerCount: 1,
      lifecycleActions: [
        'changeType',
        'freeze',
        'terminate',
        'archive',
        'delete',
      ],
      canAssignRoles: true,
      fields: ['reviewer', 'deputy', 'contracts'].map((id) => ({
        id,
        name: mark('brand'),
        kind: id === 'contracts' ? 'attachment' : 'member',
        readOnly: false,
      })),
      detailLayout: {
        tabs: [
          {
            id: 'plan',
            name: mark('modules'),
            groups: [
              {
                id: 'who',
                name: mark('title'),
                fieldIds: ['reviewer', 'contracts'],
              },
            ],
          },
          {
            id: 'more',
            name: mark('brand'),
            groups: [{ id: 'who', name: mark('title'), fieldIds: ['deputy'] }],
          },
        ],
      },
    },
    [archivedPath]: {
      id: archivedId,
      typeId: 'story',
      title: mark('modules'),
      status: 'open',
      archivedAt: moment,
      hasNewWorkflowVersion: false,
      values: {},
      assigneeIds: [],
      workflow,
      revision: '2'.repeat(64),
    },
    [archivedPath + '/comments']: { items: [] },
    [archivedPath + '/history']: { items: [] },
    [archivedPath + '/detail-form']: {
      typeId: 'story',
      context: 'detail',
      recordRevision: '2'.repeat(64),
      configRevision: 1,
      requiredRoleIds: [],
      followed: false,
      followerCount: 0,
      lifecycleActions: ['unarchive'],
      canAssignRoles: false,
      fields: [],
    },
    [recordPath.replace(/records\/.*$/, 'records:attachments')]: {
      items: [{ recordId, attachments: [file, image] }],
    },
    // The browser may not show this one.
    [recordPath + '/attachments/' + image.id]: {
      download: { url: 'https://files.test/image', expiresAt: moment },
    },
    [recordPath + '/followers']: {
      items: [{ memberId: 'maya', name: mark('brand'), followedAt: moment }],
    },
    '/open/v1/projects/test/record-schema': {
      configRevision: 1,
      types: [
        {
          id: 'story',
          key: 'story',
          name: mark('modules'),
          isTask: false,
          visibility: 'project',
          fields: [],
          workflows: [
            { initialStatusId: 'open', statuses: storyFlow.statuses },
          ],
          terminationReasons: [{ id: 'duplicate', name: mark('modules') }],
        },
      ],
      relations: [],
    },
    '/open/v1/projects/test/records/archived': { items: [] },
    '/open/v1/projects/test/record-recycle-bin': { items: [] },
    [recordPath + '/comments']: {
      items: [
        {
          ...comment,
          id: '01981f3e-7b52-7d3a-9c41-3f2b6a1d5e92',
          body: '',
          reactions: [],
          replyCount: 2,
          deleted: true,
        },
        {
          ...comment,
          replyCount: 2,
          actions: ['update', 'delete'],
          latestReplies: [{ ...comment, parentCommentId: comment.id }],
        },
      ],
    },
    [recordPath + '/history']: { items: [] },
    [recordPath + '/time-entries']: {
      items: [
        {
          id: '01981f3e-0000-7d3a-9c41-000000000010',
          workDate: today,
          minutes: 90,
          description: mark('formDescription'),
          revision: 1,
        },
      ],
    },
    [recordPath + '/time-entries/summary']: {
      totalMinutes: 150,
      entryCount: 2,
      groups: [
        { memberId: 'maya', totalMinutes: 90, entryCount: 1 },
        { memberId: 'liam', totalMinutes: 60, entryCount: 1 },
      ],
    },
    [recordPath + '/node-flow']: {
      nodeFlow: {
        nodes: ['plan', 'build'].map((id) => ({
          id,
          name: mark('modules'),
          completion: 'all',
          completionTips: mark('flowTip'),
          conclusion: {
            options: [{ id: 'pass', name: mark('modules'), outcome: 'passed' }],
          },
        })),
        edges: [{ from: 'plan', to: 'build' }],
      },
      forms: {},
      nodes: [
        {
          nodeId: 'plan',
          attempt: 1,
          state: 'completed',
          confirmedMemberIds: ['maya'],
          assigneeIds: ['maya'],
        },
        {
          nodeId: 'build',
          attempt: 1,
          state: 'active',
          confirmedMemberIds: [],
          assigneeIds: ['maya'],
          submissionRevision: '1'.repeat(64),
          canSubmit: true,
          returnTargetNodeIds: ['plan'],
        },
      ],
      attempts: [],
    },
    [recordPath + '/development-links']: {
      items: [
        {
          id: file.id,
          recordId,
          kind: 'pull_request',
          url: 'https://code.test/pull/1',
          title: mark('modules'),
          state: 'merged',
          createdAt: moment,
          updatedAt: moment,
        },
      ],
    },
    [recordPath + '/links']: {
      configRevision: 1,
      items: [
        {
          relationId: 'modules',
          sourceId: recordId,
          targetId: otherId,
          direction: 'outbound',
          record: { id: otherId, typeId: 'story', title: mark('modules') },
        },
      ],
    },
  }
  places[sprintPath] = {
    ...places[recordPath],
    id: sprintId,
    typeId: 'sprint',
    values: {},
  }
  await page.route('**/*', async (route) => {
    const url = new URL(route.request().url())
    if (url.origin !== origin) return route.abort()
    if (url.pathname === '/runtime-config.json')
      return route.fulfill({ json: { locale, deployment: 'private' } })
    if (url.pathname === '/open/v1/me/password')
      return route.fulfill({
        status: 403,
        json: { code: 'account_password_required', message: '' },
      })
    if (url.pathname === '/open/v1/auth/session')
      return route.fulfill({
        status: session,
        json:
          session === 200
            ? {
                tenantId: 'north',
                memberId: 'maya',
                name: mark('brand'),
                login: 'maya.patel',
                canChangePassword: true,
                tenantAdmin: true,
                expiresAt: new Date(Date.now() + 8 * 3_600_000).toISOString(),
                renewableUntil: new Date(
                  Date.now() + 7 * 86_400_000,
                ).toISOString(),
                csrfToken: 'token',
              }
            : { code: 'unauthenticated', message: '' },
      })
    if (
      url.pathname === '/open/v1/tenant/members' &&
      route.request().method() === 'POST'
    )
      return route.fulfill({
        status: 201,
        json: {
          id: 'noor',
          kind: 'human',
          name: mark('project'),
          active: true,
          status: 'active',
          tenantRole: 'member',
          login: mark('directoryLogin'),
          loginActivated: false,
          lastLoginAt: null,
        },
      })
    if (
      /^\/open\/v1\/tenant\/members\/[^/]+\/password-setup$/.test(url.pathname)
    )
      return route.fulfill({
        status: 201,
        json: {
          memberId: 'noor',
          login: mark('directoryLogin'),
          token: 'secret',
          url: mark('directoryLinkLabel'),
          expiresAt: moment,
        },
      })
    if (url.pathname === '/open/v1/my-work/time-entries')
      return route.fulfill(myTimeAnswer(url.searchParams))
    if (url.pathname === '/open/v1/tenant/work-calendar:preview') {
      const { startDate, endDate } = route.request().postDataJSON()
      const days = []
      const day = new Date(startDate)
      while (day.toISOString().slice(0, 10) <= endDate) {
        days.push({
          date: day.toISOString().slice(0, 10),
          working: true,
          source: 'weekday',
        })
        day.setUTCDate(day.getUTCDate() + 1)
      }
      return route.fulfill({ json: { revision: 0, days } })
    }
    if (url.pathname === '/open/v1/my-work') {
      await waitForWork
      return route.fulfill(myWorkAnswer(url.searchParams))
    }
    if (url.searchParams.get('parentId') === comment.id)
      return route.fulfill({
        json: {
          items: [
            {
              ...comment,
              id: '01981f3e-7b52-7d3a-9c41-3f2b6a1d5e93',
              parentCommentId: comment.id,
            },
          ],
        },
      })
    if (
      url.pathname.endsWith('/records:group') &&
      route.request().postDataJSON().groupBy.property === 'status'
    )
      return route.fulfill({
        json: {
          configRevision: 1,
          total: 1,
          unreadable: 0,
          groups: [
            {
              key: 'open',
              count: 1,
              statusName: mark('brand'),
              statusCategory: 'todo',
            },
          ],
        },
      })
    if (
      url.pathname === '/open/v1/projects/test/records/batch-transition:preview'
    ) {
      await waitForPreview
      return route.fulfill({
        json: {
          configRevision: 1,
          canApply: false,
          items: [
            {
              id: recordId,
              allowed: false,
              code: 'record_frozen',
              message: 'SERVER_ONLY',
            },
          ],
        },
      })
    }
    if (url.pathname === handovers)
      return route.fulfill({ status: 202, json: handover })
    // An open list asks for changes again and again.
    if (url.pathname.endsWith('/records:changes'))
      return route.fulfill({
        json: {
          cursor: 'here',
          hasMore: false,
          configRevision: 1,
          items: [],
          unavailableIds: [],
        },
      })
    if (url.pathname === imports)
      return route.fulfill({ status: 201, json: upload })
    if (url.pathname === importPath + ':apply')
      return route.fulfill({
        status: 202,
        json: { ...upload, status: 'running', validRows: 2 },
      })
    if (Object.hasOwn(places, url.pathname))
      return route.fulfill(
        found ? { json: places[url.pathname] } : { status: 503 },
      )
    if (url.pathname === '/open/v1/spaces/other/access-availability')
      return route.fulfill({
        status: 404,
        json: { code: 'space_not_found', message: '' },
      })
    if (url.pathname.startsWith('/open/v1/auth/password-setup:'))
      return route.fulfill({
        status: 404,
        json: { code: 'refused', message: 'refused' },
      })
    const file = route.request().isNavigationRequest()
      ? '/index.html'
      : url.pathname
    assert(assets.has(file), file)
    const mime = {
      js: 'text/javascript',
      css: 'text/css',
      html: 'text/html',
      woff2: 'font/woff2',
    }
    const contentType = mime[file.split('.').at(-1)]
    assert(contentType, file)
    return route.fulfill({
      body:
        contentType === 'font/woff2'
          ? Buffer.from(assets.get(file))
          : assets.get(file),
      contentType,
    })
  })
  async function visit(path) {
    await page.goto(path)
    assert.deepEqual(errors, [])
  }
  async function check(path) {
    assert.deepEqual(await violations(page), [], path)
    assert.deepEqual(errors, [])
  }
  // The calendar exposes civil dates and weekday names formatted by the browser.
  async function checkMonth(path, language, iso, durations = []) {
    const labels = await page.evaluate(
      ([locale, date]) => {
        const day = new Date(date)
        day.setUTCDate(1)
        const format = (options) =>
          new Intl.DateTimeFormat(locale, {
            ...options,
            timeZone: 'UTC',
            calendar: 'gregory',
          })
        const full = format({ dateStyle: 'full' })
        const long = format({ weekday: 'long' })
        const short = format({ weekday: 'short' })
        const month = day.getUTCMonth()
        const values = new Set([
          format({ month: 'long', year: 'numeric' }).format(day),
          String(day.getUTCFullYear()),
        ])
        while (day.getUTCMonth() === month) {
          values.add(full.format(day))
          values.add(long.format(day))
          values.add(short.format(day))
          values.add(String(day.getUTCDate()))
          day.setUTCDate(day.getUTCDate() + 1)
        }
        return [...values].sort((a, b) => b.length - a.length)
      },
      [language, iso],
    )
    const start = messages.length
    messages.push(...durations, ...labels)
    await check(path)
    messages.splice(start)
  }
  await visit('/examples')
  await page.waitForFunction(() => typeof window.examples === 'function')
  await page.evaluate(() => window.examples(true))
  await page.locator('[role="tab"][aria-controls]').waitFor()
  await check('translated examples')
  await page.evaluate(() => window.examples(false))
  assert.deepEqual(
    await violations(page),
    [
      '#initial text',
      '#active aria-label',
      '#grid aria-activedescendant #active aria-label',
      'aria-activedescendant #active',
      'AX gridcell name',
      'AX row name',
      '#data title',
      '#data text',
      '#function text',
      '#binding text',
      '#export text',
      '#mixed text',
      '#tip placeholder',
      '#tip title',
      '#submit value',
      '#name aria-label',
      '#aria aria-labelledby #hidden',
      '#aria aria-controls #hidden',
      '#help aria-description',
      '#description aria-description',
      '#details aria-braillelabel',
      '#details aria-details #hidden',
      '#error aria-errormessage #hidden',
      '#hint aria-placeholder',
      '#progress aria-valuetext',
      '#reference aria-describedby #hidden',
      '#region aria-roledescription',
      '#slider aria-valuetext',
      'AX button description',
      'AX button name',
      'AX button name',
      'AX generic description',
      'AX group name',
      'AX region roledescription',
      'AX textbox labelledby reference',
      'AX textbox description',
      'AX textbox description',
      'AX textbox name',
      'AX textbox name',
      'AX textbox value',
      ...Array(9).fill('AX InlineTextBox name'),
      ...Array(9).fill('AX StaticText name'),
    ]
      .map((where) => 'I18N-RUNTIME ' + where)
      .sort(),
  )

  const routes = {
    '/member/': ['/', 'shellSpaces'],
    '/member/settings': ['/settings', 'personalSettings'],
    '/member/organization': ['/organization', 'organizationSettings'],
    '/member/inbox': ['/inbox', 'inbox'],
    '/member/views': ['/views', 'panoTitle'],
    '/member/views/$viewId': ['/views/roadmap', 'panoShared'],
    '/member/my-work': ['/my-work', 'shellWork'],
    '/member/my-work/time': ['/my-work/time', 'myTimeTitle'],
    '/member/members': ['/members', 'directory'],
    '/member/recycle-bin': ['/recycle-bin', 'recycleBin'],
    '/member/p/$projectId': ['/p/test', 'shellProjects'],
    '/member/p/$projectId/members': ['/p/test/members', 'membersOf'],
    '/member/s/$spaceId': ['/s/demo', 'brand'],
    '/member/s/$spaceId/schedule': ['/s/demo/schedule', 'timelinePeopleTitle'],
    '/member/s/$spaceId/members': ['/s/demo/members', 'membersOf'],
    '/member/s/$spaceId/channels': ['/s/demo/channels', 'channelsOf'],
    '/member/s/$spaceId/groups': ['/s/demo/groups', 'groupsOf'],
    '/member/s/$spaceId/settings': ['/s/demo/settings', 'settingsOf'],
    '/member/s/$spaceId/audit': ['/s/demo/audit', 'spaceAuditOf'],
    '/member/s/$spaceId/p/$projectId/archive': [
      '/s/demo/p/test/archive',
      'projectArchive',
    ],
    '/member/s/$spaceId/p/$projectId/members': [
      '/s/demo/p/test/members',
      'membersOf',
    ],
    '/member/s/$spaceId/p/$projectId/settings': [
      '/s/demo/p/test/settings',
      'settingsOf',
    ],
    '/member/s/$spaceId/p/$projectId': ['/s/demo/p/test', 'shellProjects'],
    '/member/s/$spaceId/p/$projectId/m/$moduleId': [
      '/s/demo/p/test/m/story',
      'requirement',
    ],
    '/member/s/$spaceId/p/$projectId/v/$viewId': [
      '/s/demo/p/test/v/main',
      'requirement',
    ],
    '/member/s/$spaceId/p/$projectId/boards': [
      '/s/demo/p/test/boards',
      'mbBoards',
    ],
    '/member/s/$spaceId/p/$projectId/boards/$boardId': [
      '/s/demo/p/test/boards/' + boardId,
      'mbName',
    ],
    '/member/s/$spaceId/p/$projectId/sprints': [
      '/s/demo/p/test/sprints',
      'sprintsOf',
    ],
    '/member/s/$spaceId/p/$projectId/sprints/$sprintId': [
      '/s/demo/p/test/sprints/' + sprintId,
      'shellProjects',
    ],
    '/member/s/$spaceId/p/$projectId/r/$recordId': [
      '/s/demo/p/test/r/' + recordId,
      'shellProjects',
      'modules',
    ],
    __root__: ['/missing', 'notFound'],
  }
  await visit('/inventory')
  await page.waitForFunction(() => window.inventory)
  assert.deepEqual(
    await page.evaluate(() => window.inventory),
    // The gate of the member routes has no address of its own.
    [...Object.keys(routes), '/member'].sort(),
  )
  async function handoverStates() {
    const people = places['/open/v1/projects/test/members'].items
    people.push({
      id: 'liam',
      name: mark('title'),
      role: 'editor',
      kind: 'human',
      disabled: false,
    })
    await visit('/s/demo/p/test/members')
    await page
      .getByRole('list', { name: mark('members'), exact: true })
      .getByRole('listitem')
      .filter({ hasText: mark('brand') })
      .getByRole('button', { name: mark('memberActionsOf'), exact: true })
      .click()
    const action = page.getByRole('menuitem', { name: mark('memberHandover') })
    await action.waitFor()
    await check('project member actions')
    await action.click()
    const dialog = page.getByRole('dialog')
    const successor = dialog.getByRole('combobox', {
      name: mark('handoverSuccessor'),
    })
    await successor.waitFor()
    await check('choose work and successor')
    await successor.click()
    await page.getByRole('option', { name: mark('title'), exact: true }).click()
    await dialog.getByRole('button', { name: mark('handoverPreview') }).click()
    await dialog.getByText(mark('handoverFrozen')).waitFor()
    await check('handover counts and visible blockers')
    await dialog.getByRole('button', { name: mark('handoverStart') }).click()
    await dialog
      .getByText(mark('handoverChanged_other'), { exact: true })
      .waitFor()
    await check('handover results')
    people.pop()
    const directory = places['/open/v1/tenant/members'].items
    directory.push({
      id: 'liam',
      name: mark('title'),
      kind: 'human',
      active: false,
      status: 'suspended',
      tenantRole: 'member',
      login: mark('directoryLogin'),
      loginActivated: true,
      lastLoginAt: null,
    })
    await visit('/members')
    await page
      .getByRole('listitem')
      .filter({ hasText: mark('directorySuspended') })
      .getByRole('button', { name: mark('directoryActionsOf') })
      .click()
    await page
      .getByRole('menuitem', { name: mark('directoryHandover') })
      .click()
    await dialog
      .getByRole('button', { name: mark('handoverContinue') })
      .waitFor()
    await check('choose a project for a deactivated member')
    directory.pop()
  }
  async function myWorkStates() {
    const main = page.getByRole('main')
    const button = (key) => main.getByRole('button', { name: mark(key) })
    const showFinished = main.getByRole('switch', {
      name: mark('mineShowFinished'),
    })
    await button('inboxMore').waitFor()
    await main.getByRole('link').hover()
    await page
      .getByRole('tooltip')
      .filter({ hasText: mark('timelineLinkSummary') })
      .waitFor()
    await check('my work by due date and node dates')
    workState = 'failed'
    await button('inboxMore').click()
    await button('inboxMoreFailed').waitFor()
    await check('my work next page failed')
    workState = 'ready'
    await button('inboxMoreFailed').click()
    await main.getByText(mark('inboxMoreAll')).waitFor()
    await check('my work all shown')
    await main.getByRole('tab', { name: mark('mineByProject') }).click()
    await main.getByRole('heading', { name: mark('shellProjects') }).waitFor()
    await check('my work by project')
    await showFinished.click()
    await main.getByText(mark('mineFinished'), { exact: true }).waitFor()
    await check('my work with finished items')
    const pending = Promise.withResolvers()
    waitForWork = pending.promise
    try {
      await showFinished.click()
      await main.getByText(mark('placesLoading')).waitFor({ state: 'attached' })
      await check('my work loading')
    } finally {
      workState = 'failed'
      pending.resolve()
      waitForWork = undefined
    }
    await button('drawerRetry').waitFor()
    await check('my work failed')
    workState = 'empty'
    await button('drawerRetry').click()
    await main.getByRole('heading', { name: mark('mineEmpty') }).waitFor()
    await check('my work empty')
    await button('mineStateCount').first().click()
    await main.getByRole('heading', { name: mark('mineNoneInState') }).waitFor()
    await check('no work in a state')
    workState = 'ready'
  }
  async function myTimeStates() {
    const main = page.getByRole('main')
    const button = (key) =>
      main.getByRole('button', { name: mark(key), exact: true })
    await main.getByRole('link').waitFor()
    await check('my work time')
    await button('sprintAsTable').click()
    await main.getByRole('table').waitFor()
    await check('my work time as a table')
    timeState = 'empty'
    await button('chartNext').click()
    await main.getByRole('heading', { name: mark('myTimeEmpty') }).waitFor()
    await check('no work time')
    timeState = 'ready'
  }
  async function sprintStates() {
    const main = page.getByRole('main')
    const button = (key) =>
      main.getByRole('button', { name: mark(key), exact: true })
    await main.getByRole('img').waitFor()
    await check('chart of a sprint')
    await button('sprintAsTable').click()
    await main.getByRole('table').waitFor()
    await check('numbers of a sprint')
    await button('sprintMove').click()
    const dialog = page.getByRole('dialog')
    await dialog.getByRole('combobox').waitFor()
    await check('unfinished items of a sprint')
    await page.keyboard.press('Escape')
    await dialog.waitFor({ state: 'hidden' })
  }
  async function viewDialogs(saved) {
    const button = (key) =>
      page.getByRole('button', { name: mark(key), exact: true })
    const dialog = page.getByRole('dialog')
    async function inspect(title, role = 'dialog') {
      const modal = page.getByRole(role, { name: mark(title), exact: true })
      await modal.waitFor()
      await check(title)
      await page.keyboard.press('Escape')
      await modal.waitFor({ state: 'hidden' })
    }
    if (!saved) {
      await button('listActions').click()
      await page
        .getByRole('menuitem', { name: mark('exportTitle'), exact: true })
        .click()
      await inspect('exportTitle')
      await button('listActions').click()
      await page
        .getByRole('menuitem', { name: mark('jobHistory'), exact: true })
        .click()
      await inspect('jobHistory')
      const grid = page.getByRole('grid', { name: mark('gridItemsTitle') })
      await grid.getByRole('checkbox', { name: mark('gridSelectAll') }).click()
      await button('jobUpdate').click()
      await dialog
        .getByRole('combobox', { name: mark('bulkAddField') })
        .waitFor()
      await inspect('jobUpdate')
      const pending = Promise.withResolvers()
      waitForPreview = pending.promise
      try {
        await button('bulkMark').click()
        await page
          .getByRole('toolbar', { name: mark('bulkLabel') })
          .getByRole('status', { name: mark('bulkRunning') })
          .waitFor()
        await check('checking a quick action')
      } finally {
        pending.resolve()
        waitForPreview = undefined
      }
      await dialog.getByText(mark('bulkFrozen'), { exact: true }).waitFor()
      await inspect('bulkMark')
      await button('gridClearSelection').click()
      await button('listActions').click()
      await page
        .getByRole('menuitem', { name: mark('importTitle'), exact: true })
        .click()
      await button('importNext').waitFor()
      await check('import file')
      await dialog.locator('input[type=file]').setInputFiles({
        name: upload.fileName,
        mimeType: 'text/csv',
        buffer: Buffer.from('Title\nFirst\nSecond\n'),
      })
      await button('importNext').click()
      await button('importCheck').waitFor()
      await check('import columns')
      await button('importCheck').click()
      await button('importApply_other').waitFor()
      await check('import preview')
      // The dialogs are opened more than once, and each import starts anew.
      places[importPath] = importing
      await button('importApply_other').click()
      await button('importCancel').waitFor()
      await check('import progress')
      places[importPath] = {
        ...upload,
        status: 'succeeded',
        validRows: 2,
        createdRows: 2,
      }
      await dialog.getByText(mark('importCreated_other')).waitFor()
      await inspect('importTitle')
      await button('savedNew').click()
      await dialog.getByRole('textbox').fill(mark('project'))
      await dialog.getByRole('radio', { name: mark('savedShared') }).click()
      await inspect('savedNew')
      await button('savedAs').click()
      await inspect('savedAsNew')
      const board = page.getByRole('tab', {
        name: mark('tabBoard'),
        exact: true,
      })
      await board.click()
      await button('boardSettings').click()
      await page.getByRole('menuitem').waitFor()
      await check('board settings')
      await page.getByRole('menuitem').click()
      await inspect('boardLimits')
      await page
        .getByRole('tab', { name: mark('tabTable'), exact: true })
        .click()
      await button('viewGroup').click()
      await page
        .getByRole('option', { name: mark('project'), exact: true })
        .click()
      await check('group panel')
      await page.keyboard.press('Escape')
      await check('grouped table')
      await board.click()
      await page.getByRole('option').first().waitFor()
      await check('board')
      return
    }
    for (const [action, title, role] of [
      ['savedRename', 'savedRenameTitle', 'dialog'],
      ['savedCopy', 'savedCopyTitle', 'dialog'],
      ['savedDelete', 'savedDeleteTitle', 'alertdialog'],
    ]) {
      await button('savedActions').click()
      const item = page.getByRole('menuitem', {
        name: mark(action),
        exact: true,
      })
      await item.waitFor()
      await check('view menu')
      await item.click()
      await inspect(title, role)
    }
    await button('savedQuick').click()
    await dialog.getByRole('textbox').fill(mark('space'))
    await button('savedQuickAdd').click()
    await dialog.getByRole('textbox').last().fill(mark('project'))
    await check('quick filters')
    await button('savedDone').click()
    await dialog.waitFor({ state: 'hidden' })
    await button('savedAsNew').click()
    await inspect('savedAsNew')
    await button('composerSave').click()
    await inspect('savedShareTitle', 'alertdialog')
    await button('savedReset').click()
  }
  async function dialogs(path) {
    const triggers = page.getByRole('button', {
      name: mark('about'),
      exact: true,
    })
    const count = await triggers.count()
    for (let i = 0; i < count; i++) {
      await triggers.nth(i).click()
      const dialog = page.getByRole('dialog')
      await dialog.waitFor()
      await check(path + ' dialog')
      await page.keyboard.press('Escape')
      await dialog.waitFor({ state: 'hidden' })
    }
    return count
  }
  for (locale of languages) {
    // The browser writes the moments of the inbox itself.
    messages.unshift(
      ...(await page.evaluate(
        ([language, at]) =>
          [
            { dateStyle: 'full', timeStyle: 'short', hourCycle: 'h23' },
            { dateStyle: 'medium' },
            { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' },
          ].map((style) =>
            new Intl.DateTimeFormat(language, style).format(new Date(at)),
          ),
        [locale, moment],
      )),
    )
    for (const [path, ...keys] of Object.values(routes)) {
      await visit(path)
      await page.waitForFunction(
        (name) => document.title === name,
        keys.map(mark).join(' '),
      )
      if (keys.includes('modules')) {
        await page.getByRole('tab').last().waitFor()
        await page
          .locator('[data-composer-start]')
          .waitFor({ state: 'detached' })
      } else if (keys.includes('projectArchive')) {
        await page.getByText(mark('archiveEmpty'), { exact: true }).waitFor()
        await check('project archive')
        await page
          .getByRole('tab', { name: mark('recycleBin'), exact: true })
          .click()
        await page.getByText(mark('archiveBinEmpty'), { exact: true }).waitFor()
      } else if (keys.includes('requirement')) {
        await page
          .getByRole('grid')
          .getByRole('button', { name: mark('modules'), exact: true })
          .waitFor()
      } else if (keys.includes('timelinePeopleTitle')) {
        await page
          .getByRole('grid')
          .getByRole('button', { name: mark('timelineBarName') })
          .waitFor()
      } else if (keys.includes('panoTitle')) {
        await page
          .getByRole('link', { name: mark('panoShared'), exact: true })
          .waitFor()
        await page.getByRole('button', { name: mark('panoNew') }).click()
        await page
          .getByRole('textbox', { name: mark('panoViewName') })
          .waitFor()
        await check('new cross-project view')
        await page.keyboard.press('Escape')
        await page.getByRole('dialog').waitFor({ state: 'hidden' })
      } else if (keys.includes('panoShared')) {
        await page.getByText(mark('panoGridNone'), { exact: true }).waitFor()
      } else if (keys.includes('inbox')) {
        await page.getByRole('button', { name: mark('inboxRead') }).waitFor()
      } else if (keys.includes('organizationSettings')) {
        await page
          .getByRole('button', { name: mark('appNew'), exact: true })
          .waitFor()
      } else if (keys.includes('personalSettings')) {
        await page
          .getByRole('switch', { name: mark('preferenceAssigned') })
          .waitFor()
        await page.getByRole('radiogroup').waitFor()
      } else if (path.endsWith(boardId)) {
        const addChart = page.getByRole('button', {
          name: mark('mcNew'),
          exact: true,
        })
        await addChart.waitFor()
        await page.getByText(mark('mbNoCharts')).waitFor()
        await addChart.click()
        const dialog = page.getByRole('dialog', { name: mark('mcNew') })
        await dialog.getByRole('textbox', { name: mark('mcName') }).waitFor()
        await check('new chart')
        await page.keyboard.press('Escape')
        await dialog.waitFor({ state: 'hidden' })
      } else if (path.endsWith(sprintId)) {
        await sprintStates()
      } else if (keys.includes('shellWork')) {
        await myWorkStates()
      } else if (keys.includes('myTimeTitle')) {
        await myTimeStates()
      } else if (keys.includes('membersOf')) {
        await page
          .getByRole('button', { name: mark('accessApprove'), exact: true })
          .waitFor()
      } else if (keys.includes('channelsOf')) {
        await page
          .getByRole('button', { name: mark('channelNew') })
          .first()
          .waitFor()
      } else if (keys.includes('groupsOf')) {
        await page.getByRole('button', { name: mark('groupEditOne') }).waitFor()
      } else if (path.endsWith('/test/settings')) {
        await page.getByRole('button', { name: mark('fieldEdit') }).waitFor()
      } else if (keys.includes('settingsOf')) {
        await page.getByRole('radiogroup').waitFor()
      } else if (!keys.includes('notFound'))
        await page.getByRole('list').last().waitFor()
      await check(path)
      if (keys.includes('requirement'))
        await viewDialogs(path.endsWith('/v/main'))
    }
    await visit('/s/demo/p/test/r/' + archivedId)
    await page
      .getByRole('button', { name: mark('itemUnarchive'), exact: true })
      .waitFor()
    await page.getByText(mark('itemArchivedDetail'), { exact: true }).waitFor()
    await check('archived item')
    places['/open/v1/projects'].items.push({
      id: 'other',
      spaceId: 'demo',
      name: mark('project'),
    })
    await visit('/s/demo/p/test/r/' + recordId)
    await page
      .getByRole('button', { name: /itemFollowers_(one|other)/ })
      .click()
    await page.getByRole('dialog').getByRole('list').waitFor()
    await check('item followers')
    await page.keyboard.press('Escape')
    await page.getByRole('dialog').waitFor({ state: 'hidden' })
    await page
      .getByRole('list', { name: mark('brand'), exact: true })
      .getByRole('button')
      .last()
      .waitFor()
    await check('files of an item')
    await page.getByRole('button', { name: image.fileName }).first().click()
    await page.getByText(mark('fileOnlySaved'), { exact: true }).waitFor()
    await check('a file that opens in the page')
    await page.keyboard.press('Escape')
    await page.getByRole('dialog').waitFor({ state: 'hidden' })
    for (const key of [
      'duplicateTitle',
      'changeTypeTitle',
      'moveTitle',
      'itemFreeze',
      'itemTerminate',
      'recycleMove',
    ]) {
      await page
        .getByRole('button', { name: mark('itemMore'), exact: true })
        .click()
      await page.getByRole('menuitem', { name: mark(key), exact: true }).click()
      const dialog = page.getByRole(
        key === 'recycleMove' ? 'alertdialog' : 'dialog',
      )
      await dialog.waitFor()
      if (key === 'itemTerminate') await dialog.getByRole('combobox').waitFor()
      if (key === 'changeTypeTitle' || key === 'moveTitle') {
        await dialog.getByRole('combobox').click()
        await page.getByRole('option').click()
        await dialog
          .getByText(
            mark(key === 'moveTitle' ? 'moveSprint' : 'changeTypePlan'),
          )
          .waitFor()
      }
      await check(key)
      await page.keyboard.press('Escape')
      await dialog.waitFor({ state: 'hidden' })
    }
    places['/open/v1/projects'].items.pop()
    await page
      .getByRole('tab', { name: mark('tabComments'), exact: true })
      .click()
    const thread = page.getByRole('button', { name: /commentReplyCount_/ })
    await thread.first().click()
    await page
      .getByRole('list', { name: mark('commentReplies'), exact: true })
      .waitFor()
    await page
      .getByRole('button', { name: mark('commentReply'), exact: true })
      .last()
      .click()
    await page
      .getByRole('textbox', { name: mark('commentReply'), exact: true })
      .waitFor()
    await check('replies to a comment')
    await page
      .getByRole('button', { name: mark('reactionAdd'), exact: true })
      .first()
      .click()
    await page.getByRole('dialog').waitFor()
    await check('reactions to choose')
    await page.keyboard.press('Escape')
    await page.getByRole('dialog').waitFor({ state: 'hidden' })
    await page
      .getByRole('button', {
        name: mark('activityCommentActions'),
        exact: true,
      })
      .first()
      .click()
    await page
      .getByRole('menuitem', { name: mark('commentDelete'), exact: true })
      .click()
    await page.getByRole('alertdialog').waitFor()
    await check('delete a comment')
    await page.keyboard.press('Escape')
    await page.getByRole('alertdialog').waitFor({ state: 'hidden' })
    await page
      .getByRole('tab', { name: mark('workTimeTab'), exact: true })
      .click()
    await page
      .getByRole('tabpanel', { name: mark('workTimeTab'), exact: true })
      .getByRole('list')
      .waitFor()
    await check('work time tab')
    await page
      .getByRole('button', { name: mark('workTimeLog'), exact: true })
      .click()
    await page.getByRole('dialog').waitFor()
    await check('log work time dialog')
    await page.keyboard.press('Escape')
    await page.getByRole('dialog').waitFor({ state: 'hidden' })
    await page
      .getByRole('button', { name: mark('workTimeActionsOf'), exact: true })
      .click()
    await page
      .getByRole('menuitem', { name: mark('workTimeVoid'), exact: true })
      .click()
    await page.getByRole('alertdialog').waitFor()
    await check('void work time dialog')
    await page.keyboard.press('Escape')
    await page.getByRole('alertdialog').waitFor({ state: 'hidden' })
    await page.goto('/s/demo')
    await page.getByRole('button', { name: mark('brand'), exact: true }).click()
    await page.getByRole('menu').waitFor()
    await check('account menu')
    await page
      .getByRole('menuitem', { name: mark('personalSettings'), exact: true })
      .click()
    await page
      .getByRole('switch', { name: mark('preferenceAssigned') })
      .waitFor()
    await page.getByRole('link', { name: mark('personalAppearance') }).click()
    await page.getByRole('switch', { name: mark('dark') }).waitFor()
    await check('personal appearance')
    await page.getByRole('link', { name: mark('personalSecurity') }).click()
    await page.getByRole('list', { name: mark('devicesTitle') }).waitFor()
    await page.getByRole('list', { name: mark('methodsTitle') }).waitFor()
    await check('personal security')
    for (const [button, title] of [
      ['deviceEndLabel', 'deviceEndQuestion'],
      ['deviceEndOthers', 'devicesEndQuestion'],
      ['methodDisconnectLabel', 'methodDisconnectQuestion'],
    ]) {
      await page
        .getByRole('button', { name: mark(button), exact: true })
        .click()
      const confirmation = page.getByRole('alertdialog', { name: mark(title) })
      await confirmation.waitFor()
      await check(title)
      await page.keyboard.press('Escape')
      await confirmation.waitFor({ state: 'hidden' })
    }
    await page
      .getByRole('button', { name: mark('passwordChangeTitle'), exact: true })
      .click()
    const passwordDialog = page.getByRole('dialog')
    await passwordDialog.waitFor()
    await check('change password dialog')
    const current = passwordDialog.getByLabel(mark('passwordChangeCurrent'))
    const next = passwordDialog.getByLabel(mark('passwordNew'))
    await current.fill(mark('passwordChangeCurrent'))
    await next.fill(mark('passwordNew'))
    await next.press('Enter')
    await passwordDialog.getByText(mark('passwordChangeNone')).waitFor()
    await current.fill('')
    await next.fill('')
    await check('personal password')
    await page.keyboard.press('Escape')
    await passwordDialog.waitFor({ state: 'hidden' })
    await visit('/s/demo')
    await page
      .getByRole('button', { name: mark('projectNew'), exact: true })
      .click()
    await page.getByRole('radiogroup').waitFor()
    await check('new project')
    await page.keyboard.press('Escape')
    await page.getByRole('dialog').waitFor({ state: 'hidden' })
    await visit('/s/join')
    await page
      .getByRole('button', { name: mark('accessAsk'), exact: true })
      .waitFor()
    await check('request space access')
    await handoverStates()
    await visit('/s/demo/members')
    await page
      .getByRole('button', { name: mark('accessReject'), exact: true })
      .click()
    await page.getByRole('alertdialog').waitFor()
    await check('reject a request')
    await page.keyboard.press('Escape')
    await page.getByRole('alertdialog').waitFor({ state: 'hidden' })
    await page
      .getByRole('button', { name: mark('membersAdd'), exact: true })
      .click()
    await page.getByRole('radiogroup').waitFor()
    await check('add members')
    await page.keyboard.press('Escape')
    await page.getByRole('dialog').waitFor({ state: 'hidden' })
    await page
      .getByRole('button', { name: mark('memberRemoveOne'), exact: true })
      .click()
    await page.getByRole('alertdialog').waitFor()
    await check('remove a member')
    await page.keyboard.press('Escape')
    await page.getByRole('alertdialog').waitFor({ state: 'hidden' })
    await visit('/organization')
    await page
      .getByRole('button', { name: mark('appNew'), exact: true })
      .click()
    await page.getByRole('textbox', { name: mark('appName') }).waitFor()
    await check('new organization application')
    await page.keyboard.press('Escape')
    await page
      .getByRole('link', { name: mark('orgPlanningTeams'), exact: true })
      .click()
    await page
      .getByRole('button', { name: mark('teamNew'), exact: true })
      .click()
    await page.getByRole('textbox', { name: mark('teamName') }).waitFor()
    await check('new planning team')
    await visit('/organization?section=work-calendar')
    await page.getByRole('grid').getByRole('button').first().waitFor()
    await checkMonth('work calendar', locale, today, ['8:00', '0:00'])
    await visit('/organization?section=member-hours')
    await page.getByRole('button', { name: mark('hoursOpen') }).waitFor()
    await check('working hours picker')
    await visit('/organization?section=invitations')
    await page.getByRole('button', { name: mark('invitePeople') }).click()
    await page.getByRole('textbox', { name: mark('inviteAddresses') }).waitFor()
    await check('invite people')
    await visit('/members')
    await page
      .getByRole('list', { name: mark('directory'), exact: true })
      .getByRole('button', { name: mark('directoryActionsOf') })
      .first()
      .click()
    await page.getByRole('menuitem', { name: mark('directoryHours') }).click()
    await page.getByRole('button', { name: mark('hoursAdd') }).waitFor()
    await check('working hours editor')
    await visit('/members')
    await page
      .getByRole('button', { name: mark('directoryAdd'), exact: true })
      .click()
    await page.getByRole('dialog').waitFor()
    await check('add organization member')
    await page
      .getByRole('textbox', { name: mark('directoryName'), exact: true })
      .fill(mark('project'))
    await page
      .getByRole('textbox', { name: mark('directoryLogin'), exact: true })
      .fill('noor.haddad')
    await page
      .getByRole('button', { name: mark('membersAddSubmit'), exact: true })
      .click()
    await page
      .getByRole('button', { name: mark('directoryCopy'), exact: true })
      .waitFor()
    await check('share organization member setup link')
    await page.keyboard.press('Escape')
    await page.getByRole('dialog').waitFor({ state: 'hidden' })
    await visit('/s/demo/p/test/r/' + recordId)
    await page
      .getByRole('button', { name: mark('flowComplete'), exact: true })
      .click()
    await page
      .getByRole('dialog')
      .getByText(mark('flowTip'), { exact: true })
      .waitFor()
    await check('complete a node')
    await page.keyboard.press('Escape')
    await page.getByRole('dialog').waitFor({ state: 'hidden' })
    await page
      .getByRole('button', { name: mark('nodeMenu'), exact: true })
      .click()
    await page
      .getByRole('menuitem', { name: mark('nodeReturn'), exact: true })
      .click()
    await page.getByRole('dialog').waitFor()
    await check('send an item back')
    await page.keyboard.press('Escape')
    await page.getByRole('dialog').waitFor({ state: 'hidden' })
    await page.getByRole('tab', { name: mark('linksTab'), exact: true }).click()
    await page
      .getByRole('button', { name: mark('linksRemoveOne'), exact: true })
      .waitFor()
    await check('links of an item')
    await page
      .getByRole('button', { name: mark('linksAdd'), exact: true })
      .click()
    await page.getByRole('dialog').waitFor()
    await check('add links')
    await page.keyboard.press('Escape')
    await page.getByRole('dialog').waitFor({ state: 'hidden' })
    await page
      .getByRole('tab', { name: mark('developmentTab'), exact: true })
      .click()
    await page.getByText(mark('developmentMerged'), { exact: true }).waitFor()
    await check('development work of an item')
    await page
      .getByRole('button', { name: mark('developmentAdd'), exact: true })
      .click()
    await page.getByRole('dialog').waitFor()
    await check('add a development link')
    await page.keyboard.press('Escape')
    await page.getByRole('dialog').waitFor({ state: 'hidden' })
    await visit('/s/demo/channels')
    await page
      .getByRole('button', { name: mark('channelNew') })
      .first()
      .click()
    await page
      .getByRole('dialog')
      .getByRole('radiogroup', { name: mark('channelKind') })
      .waitFor()
    await check('new space channel')
    await page.keyboard.press('Escape')
    await page.getByRole('dialog').waitFor({ state: 'hidden' })
    await visit('/s/demo/groups')
    const groupDialog = page.getByRole('dialog')
    await page.getByRole('button', { name: mark('groupNew') }).click()
    await groupDialog
      .getByRole('textbox', { name: mark('placeName') })
      .waitFor()
    await groupDialog
      .getByRole('combobox', { name: mark('groupDepartments') })
      .click()
    await page
      .getByRole('combobox', { name: mark('groupDepartmentSearch') })
      .waitFor()
    await check('new group and department search')
    await page.keyboard.press('Escape')
    await page
      .getByRole('combobox', { name: mark('groupDepartmentSearch') })
      .waitFor({ state: 'hidden' })
    await page.keyboard.press('Escape')
    await groupDialog.waitFor({ state: 'hidden' })
    await page
      .getByRole('button', { name: mark('groupEditDepartments') })
      .click()
    await groupDialog
      .getByRole('combobox', { name: mark('groupAdmins') })
      .waitFor()
    await check('system group departments')
    await page.keyboard.press('Escape')
    await groupDialog.waitFor({ state: 'hidden' })
    await page.getByRole('button', { name: mark('groupEditOne') }).click()
    await groupDialog
      .getByRole('checkbox', { name: mark('groupActive') })
      .uncheck()
    await groupDialog
      .getByRole('button', { name: mark('composerSave') })
      .click()
    await page
      .getByRole('alertdialog', { name: mark('groupDeactivateTitle') })
      .waitFor()
    await check('deactivate a group')
    await page.keyboard.press('Escape')
    await page.getByRole('alertdialog').waitFor({ state: 'hidden' })
    await groupDialog.waitFor()
    await check('where a group is used')
    await page.keyboard.press('Escape')
    await groupDialog.waitFor({ state: 'hidden' })
    await visit('/s/demo/settings')
    await page.getByRole('radiogroup').waitFor()
    await page
      .getByRole('combobox', { name: mark('policyApprovers') })
      .waitFor()
    await check('space approvers')
    await page
      .getByRole('button', { name: mark('recycleMove'), exact: true })
      .click()
    await page.getByRole('dialog').waitFor()
    await check('recycle space dialog')
    await page.keyboard.press('Escape')
    await page.getByRole('dialog').waitFor({ state: 'hidden' })
    await visit('/s/demo/p/test/settings?section=basics')
    await page.getByRole('switch', { name: mark('requestSwitch') }).waitFor()
    await check('project requests')
    await visit('/s/demo/p/test/settings?section=automation')
    await page.getByText(mark('autoEmpty'), { exact: true }).waitFor()
    await check('project automation')
    await page.getByRole('button', { name: mark('autoTemplates') }).click()
    await page.getByRole('dialog').getByText(mark('lineRule')).waitFor()
    await check('automation template')
    await page.keyboard.press('Escape')
    await page.getByRole('dialog').waitFor({ state: 'hidden' })
    await page.getByRole('button', { name: mark('autoNew') }).click()
    await page.getByRole('checkbox', { name: mark('whenImported') }).waitFor()
    await page.getByRole('combobox', { name: mark('autoAction') }).waitFor()
    await page.getByRole('button', { name: mark('compareAdd') }).click()
    await page.getByRole('combobox', { name: mark('compareField') }).waitFor()
    await check('new automation rule and condition')
    await page.getByRole('combobox', { name: mark('autoAction') }).click()
    await page.getByRole('option', { name: mark('thenChannel') }).click()
    await page
      .getByRole('combobox', { name: mark('thenDestination') })
      .waitFor()
    await check('channel message step')
    await page.getByRole('combobox', { name: mark('autoEvent') }).click()
    await page.getByRole('option', { name: mark('whenDwell') }).click()
    // It starts with a number. A text in its place also shows what the field asks for.
    await page
      .getByRole('textbox', { name: mark('planMinutes') })
      .fill(mark('title'))
    await page.getByText(mark('planMinutesRange')).waitFor()
    await check('automation dwell time')
    await page.keyboard.press('Escape')
    await page.getByRole('alertdialog').waitFor()
    await check('discard rule changes')
    await page.getByRole('button', { name: mark('autoDiscard') }).click()
    await page.getByRole('dialog').waitFor({ state: 'hidden' })
    await visit('/s/demo/p/test/settings')
    await page
      .getByRole('button', { name: mark('typeNew'), exact: true })
      .click()
    await page.getByRole('radiogroup').waitFor()
    await check('new type')
    await page.keyboard.press('Escape')
    await page.getByRole('dialog').waitFor({ state: 'hidden' })
    await page
      .getByRole('button', { name: mark('fieldEdit'), exact: true })
      .click()
    await page.getByRole('button', { name: mark('flowRuleAdd') }).click()
    await page
      .getByRole('combobox', { name: mark('workflowRuleLine') })
      .waitFor()
    await check('workflow routing and the default for new items')
    await page.keyboard.press('Escape')
    await page.getByRole('dialog').waitFor({ state: 'hidden' })
    await visit('/s/demo/p/test/settings?section=workflows')
    await page
      .getByRole('button', { name: mark('fieldEdit'), exact: true })
      .click()
    await page.getByRole('switch').click()
    await check('edit a workflow')
    await page.keyboard.press('Escape')
    await page.getByRole('dialog').waitFor({ state: 'hidden' })
    await visit('/s/demo/p/test/settings?section=roles')
    await page
      .getByRole('button', { name: mark('fieldEdit'), exact: true })
      .click()
    await page.getByRole('switch').waitFor()
    await check('edit a role')
    await page.keyboard.press('Escape')
    await page.getByRole('dialog').waitFor({ state: 'hidden' })
    await visit('/s/demo/p/test/settings?section=new-items')
    await page
      .getByRole('button', { name: mark('fieldEdit'), exact: true })
      .click()
    await page.getByRole('switch').click()
    await check('edit the form of a new item')
    await page.keyboard.press('Escape')
    await page.getByRole('dialog').waitFor({ state: 'hidden' })
    await visit('/s/demo/p/test/settings?section=termination-reasons')
    await page
      .getByRole('button', { name: mark('fieldEdit'), exact: true })
      .click()
    await page
      .getByRole('button', { name: mark('typeReasonAdd'), exact: true })
      .click()
    await page
      .getByRole('checkbox', { name: mark('typeReasonEnabled') })
      .waitFor()
    await check('edit reasons for termination')
    await page.keyboard.press('Escape')
    await page.getByRole('dialog').waitFor({ state: 'hidden' })
    await visit('/s/demo/p/test/settings?section=defaults')
    await page
      .getByRole('button', { name: mark('fieldEdit'), exact: true })
      .click()
    const defaultChoice = page.getByRole('combobox', { name: mark('title') })
    await defaultChoice.click()
    await page.getByRole('option', { name: mark('brand') }).click()
    await page.getByRole('listbox').waitFor({ state: 'hidden' })
    await check('edit default values for new items')
    await defaultChoice.click()
    await page.getByRole('button', { name: mark('gridClearSelection') }).click()
    await page.getByRole('listbox').waitFor({ state: 'hidden' })
    await check('clear a default choice')
    await page.keyboard.press('Escape')
    await page.getByRole('dialog').waitFor({ state: 'hidden' })
    await visit('/s/demo/p/test/settings?section=access')
    await page
      .getByRole('button', { name: mark('fieldEdit'), exact: true })
      .click()
    await page.getByRole('combobox', { name: mark('accessFields') }).click()
    await page.getByRole('option').first().click()
    await page.keyboard.press('Escape')
    await page.getByRole('listbox').waitFor({ state: 'hidden' })
    await page
      .getByRole('button', { name: mark('composerSave'), exact: true })
      .click()
    await check('access to a type')
    await page.keyboard.press('Escape')
    await page.getByRole('dialog').waitFor({ state: 'hidden' })
    await visit('/s/demo/p/test/settings?section=actions')
    const editActions = page.getByRole('button', {
      name: mark('fieldEdit'),
      exact: true,
    })
    await editActions.waitFor()
    await check('actions of the types')
    await editActions.click()
    await page
      .getByRole('combobox', { name: mark('actionUpdate'), exact: true })
      .click()
    await page
      .getByRole('option', { name: mark('actionPeople'), exact: true })
      .click()
    await page.getByRole('listbox').waitFor({ state: 'hidden' })
    await page.getByRole('combobox', { name: mark('actionGroups') }).click()
    await page.getByRole('option', { name: group.name }).waitFor()
    await check('project permission groups')
    await page.keyboard.press('Escape')
    await page.getByRole('listbox').waitFor({ state: 'hidden' })
    await page
      .getByRole('button', { name: mark('composerSave'), exact: true })
      .click()
    await check('actions on a type')
    await page.keyboard.press('Escape')
    await page.getByRole('dialog').waitFor({ state: 'hidden' })
    await visit('/s/demo/p/test/settings?section=step-forms')
    await page
      .getByRole('button', { name: mark('stepFormNew'), exact: true })
      .click()
    await page.getByRole('combobox', { name: mark('stepFormType') }).click()
    await page.getByRole('option').first().click()
    await page
      .getByRole('button', { name: mark('composerSave'), exact: true })
      .click()
    await check('new form of a step')
    await page.keyboard.press('Escape')
    await page.getByRole('dialog').waitFor({ state: 'hidden' })
    await visit('/s/demo/p/test/settings?section=item-page')
    await page
      .getByRole('button', { name: mark('fieldEdit'), exact: true })
      .click()
    await page.getByRole('switch').click()
    await page
      .getByRole('button', { name: mark('pageGroupAdd'), exact: true })
      .click()
    await check('edit the page of an item')
    await page.keyboard.press('Escape')
    await page.getByRole('dialog').waitFor({ state: 'hidden' })
    await visit('/s/demo/p/test/settings?section=workflows')
    await page
      .getByRole('button', { name: mark('flowNodesOf'), exact: true })
      .click()
    await page.getByRole('tab').last().click()
    await check('nodes of a workflow')
    await page
      .getByRole('tabpanel')
      .last()
      .getByRole('button', { name: mark('fieldChange'), exact: true })
      .click()
    await page.getByRole('switch').first().waitFor()
    await page.getByRole('textbox', { name: mark('flowTip') }).waitFor()
    await page.getByText(mark('flowTipHelp'), { exact: true }).waitFor()
    await check('edit a node and its completion message')
    await page.keyboard.press('Escape')
    await page.getByRole('dialog').waitFor({ state: 'hidden' })
    // The first node decides about its ways.
    await page.getByRole('tab').nth(-4).click()
    await page
      .getByRole('tabpanel')
      .last()
      .getByRole('button', { name: mark('fieldChange'), exact: true })
      .click()
    await page
      .getByRole('group', { name: mark('flowRuleNumber'), exact: true })
      .waitFor()
    await check('review of a node, decided by rules')
    await page
      .getByRole('button', { name: mark('composerSave'), exact: true })
      .click()
    await check('ways of a node')
    await page.keyboard.press('Escape')
    await page.getByRole('dialog').waitFor({ state: 'hidden' })
    await visit('/s/demo/p/test/settings?section=relations')
    await page
      .getByRole('button', { name: mark('relationNew'), exact: true })
      .click()
    await page.getByRole('switch').waitFor()
    await page
      .getByRole('button', { name: mark('composerSave'), exact: true })
      .click()
    await check('new relation')
    await page.keyboard.press('Escape')
    await page.getByRole('dialog').waitFor({ state: 'hidden' })
    await visit('/s/demo/p/test/settings?section=versions')
    await page
      .getByRole('button', { name: mark('versionShowOf'), exact: true })
      .last()
      .click()
    await page.getByText(mark('versionMoved_other')).waitFor()
    await check('versions')
    await visit('/s/demo/p/test/settings?section=navigation')
    await page
      .getByRole('button', { name: mark('entryNew'), exact: true })
      .click()
    await page.getByRole('switch').waitFor()
    await check('new entry')
    await page.keyboard.press('Escape')
    await page.getByRole('dialog').waitFor({ state: 'hidden' })
    await page
      .getByRole('button', { name: mark('optionRemove'), exact: true })
      .click()
    await page.getByRole('alertdialog').waitFor()
    await check('remove an entry')
    await page.keyboard.press('Escape')
    await page.getByRole('alertdialog').waitFor({ state: 'hidden' })
    await visit('/s/demo/p/test/settings?section=fields')
    for (const [name, role, waitFor] of [
      ['fieldEdit', 'dialog', 'optionAdd'],
      ['fieldNew', 'dialog', 'fieldKind'],
      ['draftReview', 'dialog', 'issueOther'],
      ['draftDiscard', 'alertdialog', 'draftDiscardDetail'],
    ]) {
      await page.getByRole('button', { name: mark(name), exact: true }).click()
      const dialog = page.getByRole(role)
      await dialog.getByText(mark(waitFor), { exact: true }).first().waitFor()
      if (name === 'fieldEdit') {
        await dialog.getByRole('combobox', { name: mark('colorOf') }).click()
        await page.getByRole('option', { name: mark('colorPink') }).waitFor()
        await check('named option colors')
        await page.keyboard.press('Escape')
        await page.getByRole('listbox').waitFor({ state: 'hidden' })
      }
      if (name === 'fieldNew') {
        await dialog.getByRole('combobox', { name: mark('fieldKind') }).click()
        await page.getByRole('option', { name: mark('kindNumber') }).click()
        await dialog
          .getByRole('checkbox', { name: mark('numberGrouping') })
          .click()
        await check('number format and example')
      }
      await check('project settings ' + name)
      await page.keyboard.press('Escape')
      await dialog.waitFor({ state: 'hidden' })
    }
    await page
      .getByRole('button', { name: mark('fieldMore'), exact: true })
      .click()
    await page
      .getByRole('menuitem', { name: mark('panelRemoveItem'), exact: true })
      .click()
    await page.getByRole('alertdialog').waitFor()
    await check('remove a field')
    await page.keyboard.press('Escape')
    await page.getByRole('alertdialog').waitFor({ state: 'hidden' })
    await visit('/s/demo/audit')
    await page.locator('[data-action-list] button').first().click()
    await page.locator('dl').waitFor()
    await check('space audit detail')
    await visit('/s/demo/p/test')
    await page
      .getByRole('button', { name: mark('recycleMore'), exact: true })
      .click()
    await page
      .getByRole('menuitem', { name: mark('recycleMove'), exact: true })
      .click()
    await page.getByRole('alertdialog').waitFor()
    await check('recycle project dialog')
    await page.keyboard.press('Escape')
    await page.getByRole('alertdialog').waitFor({ state: 'hidden' })
    await visit('/')
    await page
      .getByRole('button', { name: mark('spaceNew'), exact: true })
      .click()
    await page.getByRole('dialog').waitFor()
    await check('new space')
    await page.keyboard.press('Escape')
    await page.getByRole('dialog').waitFor({ state: 'hidden' })
    await page.getByRole('button', { name: mark('search') }).click()
    await page.getByText(mark('searchStart'), { exact: true }).waitFor()
    await check('empty search')
    await page.getByRole('combobox').fill(mark('title'))
    await page.getByText(mark('searchPartial'), { exact: true }).waitFor()
    await page.getByText(mark('timelineLinkSummary'), { exact: true }).waitFor()
    await check('search')
    await visit('/s/other')
    await page.getByText(mark('placeGone'), { exact: true }).waitFor()
    await check('missing space')
    found = false
    await visit('/')
    await page.getByText(mark('placesFailed'), { exact: true }).waitFor()
    await check('failed spaces')
    found = true
    for (const [status, path, title] of [
      [401, '/', 'signInTitle'],
      [503, '/', 'sessionUnverified'],
      [401, '/#password-setup=token', 'invitationGone'],
    ]) {
      session = status
      await visit('about:blank')
      await visit(path)
      await page.locator('h1').waitFor()
      // The title follows the page a moment later.
      await page.waitForFunction((name) => document.title === name, mark(title))
      await check(title)
      if (title === 'signInTitle') {
        const password = page.getByLabel(mark('signInPassword'))
        await page.getByLabel(mark('signInLogin')).fill(mark('signInLogin'))
        await password.fill(mark('signInPassword'))
        await password.press('Enter')
        await page.getByText(mark('signInNoOrganization')).waitFor()
        await password.fill('')
        await check('sign-in address')
      }
    }
    session = 200
  }
  await page.route('/broken-avatar.png', (route) => route.abort('failed'))
  await page.addInitScript((data) => {
    window.story = data.find(
      (item) => item.id === new URLSearchParams(location.search).get('id'),
    )
  }, stories)
  for (const story of stories) {
    await visit('/story?id=' + encodeURIComponent(story.id))
    await page.locator('#root > *').first().waitFor()
    // The editor replaces its start while the two trees are read.
    await page.locator('[data-composer-start]').waitFor({ state: 'detached' })
    if (story.importPath === './src/calendar-month.stories.tsx')
      await checkMonth(
        story.id,
        story.exportName === 'Dark' ? 'zh-CN' : 'en',
        '2026-05-01',
      )
    else await check(story.id)
    await dialogs(story.id)
  }
  const count = Object.keys(routes).length
  console.log(`Pseudo-locale: ${count} routes, ${stories.length} stories`)
} finally {
  await browser.close()
}
