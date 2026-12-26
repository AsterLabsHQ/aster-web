import { expect, type Locator, type Page } from '@playwright/test'
import { serveDefinition, start, stories } from './project-definitions'

const firstPage = { timeout: 20_000 }
const button = (scope: Page | Locator, name: string) =>
  scope.getByRole('button', { name, exact: true })
const section = (page: Page, name: string) =>
  page
    .getByRole('navigation', { name: 'Sections of the settings' })
    .getByRole('link', { name, exact: true })
const row = (page: Page, name: string, list = 'Fields') =>
  page
    .getByRole('list', { name: list })
    .getByRole('listitem')
    .filter({ hasText: name })

async function open(page: Page) {
  await page.goto('/s/design/p/apollo', { waitUntil: 'commit' })
  await button(page, 'Settings').click(firstPage)
  await expect(page).toHaveURL('/s/design/p/apollo/settings')
  await expect(page.getByRole('heading', { level: 1 })).toHaveAccessibleName(
    'Settings of Apollo',
  )
}

async function openFields(page: Page) {
  await open(page)
  await section(page, 'Fields').click()
  await expect(page).toHaveURL('/s/design/p/apollo/settings?section=fields')
}

async function choose(page: Page, field: string, name: string) {
  await page.getByRole('combobox', { name: field, exact: true }).click()
  await page.getByRole('option', { name, exact: true }).click()
}

// One of a list that stays open for more. The list takes a moment to go.
async function pick(page: Page, field: string, name: string) {
  await choose(page, field, name)
  await page.keyboard.press('Escape')
  await expect(page.getByRole('listbox')).toHaveCount(0)
}

async function publish(page: Page) {
  const state = await serveDefinition(page)
  await openFields(page)
  const draft = page.getByRole('region', { name: 'Unpublished changes' })
  await expect(row(page, 'Size')).toContainText('Used by Task')
  await expect(draft).toHaveCount(0)

  await button(page, 'New field').click()
  const dialog = page.getByRole('dialog', { name: 'New field' })
  await button(dialog, 'Save').click()
  const name = dialog.getByRole('textbox', { name: 'Name', exact: true })
  await expect(name).toBeFocused()
  await expect(dialog).toContainText('Enter a name')
  await name.fill('Risk')
  await choose(page, 'Kind', 'Single choice')
  // Enter goes on to the next option instead of sending the form.
  await dialog.getByRole('textbox', { name: /Option 1/ }).fill('Low')
  await page.keyboard.press('Enter')
  await expect(dialog.getByRole('textbox', { name: /Option 2/ })).toBeFocused()
  await page.keyboard.type('High')
  await choose(page, 'Used by', 'Story')
  await page.keyboard.press('Escape')
  await button(dialog, 'Save').click()
  await expect(dialog).toHaveCount(0)
  await expect(button(page, 'New field')).toBeFocused()
  await expect(row(page, 'Risk')).toContainText('Single choice · New')
  await expect(row(page, 'Risk')).toContainText('Used by Story')

  const [size, sum, risk] = state.draft.fields
  // What this page does not know comes back as it was.
  expect([size, sum]).toEqual(start.fields)
  expect(risk?.options?.map(({ label }) => label)).toEqual(['Low', 'High'])
  expect(state.draft.roles).toEqual(start.roles)
  expect(state.draft.types[0]).toEqual({
    ...start.types[0],
    fieldBindings: [{ fieldId: risk?.id }],
  })
  expect(state.draft.forms[0]?.fields).toEqual([{ fieldId: risk?.id }])

  await button(draft, 'Review and publish').click()
  const review = page.getByRole('dialog', { name: 'Publish changes' })
  const changes = review.getByRole('list', { name: 'What changes' })
  await expect(changes.getByRole('listitem')).toHaveCount(2)
  await expect(changes).toContainText('12 items use this type')
  // Somebody makes an item meanwhile, so the person sees the effect again.
  state.hash = 'second-look'
  await button(review, 'Publish').click()
  await expect(review.getByRole('alert')).toContainText('Look at it again')
  await button(review, 'Publish').click()
  await expect(review).toHaveCount(0)
  await expect(page.getByText('Changes published')).toBeVisible()
  // The button that opened the dialog is gone.
  await expect(page.getByRole('main')).toBeFocused()
  await expect(draft).toHaveCount(0)
  await expect(row(page, 'Risk')).not.toContainText('New')
  expect(state.published.fields).toHaveLength(3)

  // The items may hold values, so the kind stays now.
  await button(page, 'Edit “Risk”').click()
  await expect(
    page.getByRole('dialog').getByRole('combobox', { name: 'Kind' }),
  ).toBeDisabled()
  const edit = page.getByRole('dialog', { name: 'Edit “Risk”' })
  await edit.getByRole('textbox', { name: 'Name of “Low”' }).fill('Priority')
  // Another administrator changed the options while this dialog was open.
  const [low, high] = state.draft.fields.at(-1)?.options ?? []
  if (!low || !high) throw new Error('Missing choices')
  Object.assign(low, { color: 'pink' })
  Object.assign(high, { color: 'red', parentId: low.id, disabled: true })
  state.revision += 1
  await button(edit, 'Save').click()
  await expect(edit.getByRole('alert')).toContainText(
    'Somebody else changed the configuration',
  )
  await button(edit, 'Save').click()
  await expect(edit).toHaveCount(0)
  expect(state.draft.fields.at(-1)?.options).toEqual([
    { ...low, label: 'Priority' },
    high,
  ])
}

async function recover(page: Page) {
  const state = await serveDefinition(page)
  await openFields(page)
  // Another administrator changed the draft since.
  await expect(row(page, 'Size')).toHaveCount(1)
  state.revision = 5
  state.draft.fields.push({
    id: 'team',
    key: 'team',
    name: 'Team',
    kind: 'text',
  })
  await button(page, 'Edit “Size”').click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('textbox', { name: 'Name', exact: true }).fill('Cost')
  await button(dialog, 'Save').click()
  await expect(dialog.getByRole('alert')).toContainText(
    'apply your change to the latest version',
  )
  await button(dialog, 'Save').click()
  await expect(dialog).toHaveCount(0)
  // Nothing of theirs is lost.
  await expect(row(page, 'Team')).toHaveCount(1)
  await expect(row(page, 'Cost')).toContainText('Changed')

  // The project went on, for example with its navigation. The draft follows.
  state.project = 4
  state.issues = [
    {
      code: 'option_in_use',
      message: '',
      location: { kind: 'field', id: 'size', name: 'Cost' },
    },
  ]
  await page.reload({ waitUntil: 'commit' })
  await button(page, 'Review and publish').click(firstPage)
  const review = page.getByRole('dialog', { name: 'Publish changes' })
  const issues = review.getByRole('list', { name: 'What stops' })
  await expect(issues).toContainText('Items still use an option')
  await expect(button(review, 'Publish')).toBeDisabled()
  expect(state.base).toBe(4)
  await button(review, 'Cancel').click()

  await button(page, 'More for “Cost”').click()
  await page.getByRole('menuitem', { name: 'Remove' }).click()
  await button(page.getByRole('alertdialog'), 'Remove').click()
  await expect(row(page, 'Cost')).toHaveCount(0)
  expect(state.draft.types[1]?.fieldBindings).toEqual([])

  await button(page, 'Discard').click()
  await button(page.getByRole('alertdialog'), 'Discard').click()
  await expect(row(page, 'Size')).toHaveCount(1)
  await expect(button(page, 'Discard')).toHaveCount(0)
  await expect(page.getByRole('main')).toBeFocused()
  expect(state.restored).toEqual(['3'])
}

async function kinds(page: Page) {
  const state = await serveDefinition(page)
  await open(page)
  await expect(section(page, 'Types')).toHaveAttribute('aria-current', 'page')
  await expect(row(page, 'Task', 'Types')).toContainText('1 field')

  await button(page, 'New type').click()
  const dialog = page.getByRole('dialog', { name: 'New type' })
  await button(dialog, 'Save').click()
  const name = dialog.getByRole('textbox', { name: 'Name' })
  await expect(name).toBeFocused()
  await name.fill('Bug')
  await choose(page, 'Fields', 'Size')
  await page.keyboard.press('Escape')
  await button(dialog, 'Save').click()
  await expect(dialog).toHaveCount(0)
  await expect(button(page, 'New type')).toBeFocused()
  await expect(row(page, 'Bug', 'Types')).toContainText('Item · New')
  const bug = state.draft.types.at(-1)
  expect(bug?.key).toMatch(/^type_[0-9a-f]{8}$/)
  expect(bug).toEqual({
    id: bug?.id,
    key: bug?.key,
    name: 'Bug',
    fieldBindings: [{ fieldId: 'size' }],
    roleIds: [],
    workflowIds: [],
  })
  expect(state.draft.types.slice(0, 2)).toEqual(start.types)

  // The project uses it, so its items stand where they stand.
  await button(page, 'Edit “Story”').click()
  const story = page.getByRole('dialog')
  await expect(story.getByRole('radio', { name: 'Task' })).toBeDisabled()
  await story.getByRole('switch', { name: 'People can make new items' }).click()
  await button(story, 'Save').click()
  await expect(story).toHaveCount(0)
  await expect(row(page, 'Story', 'Types')).toContainText('No new items')
  expect(state.draft.types[0]).toEqual({ ...start.types[0], disabled: true })

  // The address names the section, so it can be shared, and Back leads to the one before.
  await section(page, 'Fields').click()
  await expect(row(page, 'Size')).toContainText('Used by Task, Bug')
  await page.reload({ waitUntil: 'commit' })
  await expect(row(page, 'Size')).toBeVisible(firstPage)
  await page.goBack()
  await expect(row(page, 'Bug', 'Types')).toBeVisible(firstPage)

  await button(page, 'More for “Story”').click()
  await page.getByRole('menuitem', { name: 'Remove' }).click()
  await button(page.getByRole('alertdialog'), 'Remove').click()
  await expect(row(page, 'Story', 'Types')).toHaveCount(0)
  expect(state.draft.forms).toEqual([])
  state.issues = [{ code: 'invalid_module', message: '' }]
  await button(page, 'Review and publish').click()
  await expect(
    page.getByRole('dialog').getByRole('list', { name: 'What stops' }),
  ).toContainText('Remove that entry first')
}

async function navigation(page: Page) {
  const state = await serveDefinition(page)
  await open(page)
  await section(page, 'Navigation').click()
  const entries = page.getByRole('region', { name: 'Entries' })
  await expect(entries).toContainText('Stories')
  const names = () => state.modules.map(({ name }) => name)

  // People do not find the items of this type yet.
  await button(page, 'Add an entry for “Task”').click()
  const dialog = page.getByRole('dialog')
  const name = dialog.getByRole('textbox', { name: 'Name' })
  await expect(name).toHaveValue('Task')
  await name.fill('Tasks')
  await choose(page, 'Symbol', 'Board')
  await button(dialog, 'Save').click()
  await expect(dialog).toHaveCount(0)
  // The button that opened the dialog is gone.
  await expect(button(page, 'New entry')).toBeFocused()
  await expect(page.getByText('Types without an entry')).toHaveCount(0)
  expect(state.modules).toEqual([
    stories,
    {
      id: state.modules[1]?.id,
      name: 'Tasks',
      typeId: 'task',
      icon: 'board',
      hidden: false,
    },
  ])

  // The view stays when the entry is hidden or moved.
  await button(page, 'Edit “Stories”').click()
  await dialog.getByRole('switch', { name: 'Shown' }).click()
  await button(dialog, 'Save').click()
  await expect(dialog).toHaveCount(0)
  await expect(entries).toContainText('Hidden')
  await entries.getByRole('button', { name: 'Move Stories' }).focus()
  await page.keyboard.press('ArrowDown')
  await expect.poll(names).toEqual(['Tasks', 'Stories'])
  expect(state.modules[1]).toEqual({ ...stories, icon: 'layers', hidden: true })

  // Somebody else changed the project. The order comes back with the reason.
  const move = entries.getByRole('button', { name: 'Move Tasks' })
  await expect(move).toBeEnabled()
  state.project += 1
  const incident = {
    id: 'incident',
    key: 'incident',
    name: 'Incident',
    fieldBindings: [],
    roleIds: [],
    workflowIds: [],
  }
  state.published.types.push(incident)
  state.draft.types.push(incident)
  await move.focus()
  await page.keyboard.press('ArrowDown')
  await expect(entries.getByRole('alert')).toContainText(
    'Somebody else changed the configuration',
  )
  expect(names()).toEqual(['Tasks', 'Stories'])
  await expect(button(page, 'Add an entry for “Incident”')).toBeVisible()
  await expect(move).toBeFocused()

  await button(page, 'Remove “Tasks”').click()
  await button(page.getByRole('alertdialog'), 'Remove').click()
  await expect(button(page, 'Edit “Tasks”')).toHaveCount(0)
  await expect(button(page, 'New entry')).toBeFocused()
  await expect(page.getByText('Types without an entry')).toBeVisible()
  await expect(button(page, 'Add an entry for “Task”')).toBeVisible()

  // The draft builds on the new version of the project, so nothing is outdated.
  await section(page, 'Types').click()
  await button(page, 'New type').click()
  await name.fill('Bug')
  await button(dialog, 'Save').click()
  await expect(dialog).toHaveCount(0)
  await section(page, 'Navigation').click()
  await expect(
    page.getByText('Publish first, then you can add an entry: Bug'),
  ).toBeVisible()
}

async function workflows(page: Page) {
  const state = await serveDefinition(page)
  await open(page)
  await section(page, 'Workflows').click()
  const line = row(page, 'Default', 'Workflows')
  await expect(line).toContainText('2 statuses')
  await expect(line).toContainText('Used by Story')

  await button(page, 'Edit “Default”').click()
  const dialog = page.getByRole('dialog', { name: 'Edit “Default”' })
  // A new status can follow every other, because so far they all can.
  await dialog.getByRole('textbox', { name: 'Name of “Open”' }).press('Enter')
  const added = dialog.getByRole('textbox', { name: 'Name of “Status 2”' })
  await expect(added).toBeFocused()
  await button(dialog, 'Save').click()
  await expect(dialog).toContainText('Every status needs a name')
  await added.fill('Review')
  await dialog.getByRole('switch', { name: 'From every status' }).click()
  // Items no longer go straight from the first status to the new one. Another way stays.
  await choose(page, 'From “Open” to', 'Review')
  await page.keyboard.press('Escape')
  await expect(page.getByRole('listbox')).toHaveCount(0)
  // The owner of an item closes it already. Now only they open it again.
  await pick(page, 'Moves for some people only', 'Closed → Open')
  await button(dialog, 'Save').click()
  await expect(dialog).toContainText('Choose a role, or take the move off')
  await pick(page, 'Who can move an item from “Closed” to “Open”', 'Owner')
  // Another administrator adds a step form while the workflow is open.
  const close = state.draft.workflows[0]?.transitions[0]
  if (!close) throw new Error('Missing move')
  close.formId = 'closing'
  state.draft.types[0]?.fieldBindings.push({ fieldId: 'size' })
  state.draft.forms.push({
    id: 'closing',
    key: 'closing',
    name: 'Size at closing',
    typeId: 'story',
    context: 'transition',
    fields: [{ fieldId: 'size' }],
  })
  state.revision += 1
  await button(dialog, 'Save').click()
  await expect(dialog.getByRole('alert')).toContainText(
    'Somebody else changed the configuration',
  )
  expect(state.revision).toBe(1)
  await button(dialog, 'Save').click()
  await expect(dialog).toHaveCount(0)
  expect(state.revision).toBe(2)
  await expect(line).toContainText('Changed')
  await expect(line).toContainText('3 statuses')
  expect(state.draft.workflows[0]).toMatchObject({
    statuses: [
      { id: 'open', color: 'brown' },
      { name: 'Review' },
      { id: 'closed' },
    ],
    transitions: [
      { from: 'open', to: 'closed', roleIds: ['owner'], formId: 'closing' },
      { from: 'closed', to: 'open', roleIds: ['owner'] },
      { from: expect.any(String), to: 'open' },
      { from: expect.any(String), to: 'closed' },
      { from: 'closed', to: expect.any(String) },
    ],
  })

  // Publishing leaves the items alone, unless somebody says otherwise.
  await button(page, 'Review and publish').click()
  const review = page.getByRole('dialog', { name: 'Publish changes' })
  const upgrade = review.getByRole('switch', { name: 'Move unfinished items' })
  await expect(upgrade).not.toBeChecked()
  await upgrade.click()
  await expect(review).toContainText('9 items move.')
  await expect(review).toContainText('2 items stay')
  // The next look starts without that decision.
  await button(review, 'Cancel').click()
  await expect(review).toHaveCount(0)
  await button(page, 'Review and publish').click()
  await expect(upgrade).not.toBeChecked()
  await upgrade.click()
  await expect(review).toContainText('9 items move.')
  await button(review, 'Publish').click()
  await expect(review).toHaveCount(0)
  await expect(page.getByText('The items move in the background')).toBeVisible()
  expect(state.upgraded).toBe(true)

  // Types without a workflow use the standard one.
  await button(page, 'More for “Default”').click()
  await page.getByRole('menuitem', { name: 'Remove' }).click()
  await button(page.getByRole('alertdialog'), 'Remove').click()
  await expect(line).toHaveCount(0)
  expect(state.draft.types[0]).toMatchObject({ workflowIds: [] })
}

async function nodes(page: Page) {
  const state = await serveDefinition(page)
  const flow = () => state.draft.workflows.at(-1)?.nodeFlow
  await open(page)
  await section(page, 'Workflows').click()
  await button(page, 'New workflow').click()
  // The list of a field is a dialog too.
  const dialog = page.getByRole('dialog', { name: /^(?:New|Edit) / })
  const name = dialog.getByRole('textbox', { name: 'Name', exact: true })
  await name.fill('Delivery')
  await dialog.getByRole('radio', { name: 'By nodes' }).click()
  await button(dialog, 'Save').click()
  await expect(dialog).toHaveCount(0)
  const line = row(page, 'Delivery', 'Workflows')
  await expect(line).toContainText('1 node · New')

  // The nodes look as they do in an item. The card of one changes it.
  await button(page, 'Nodes of “Delivery”').click()
  const graph = line.getByRole('tablist', { name: 'Nodes of “Delivery”' })
  await expect(graph.getByRole('tab', { name: 'Start' })).toBeVisible(firstPage)
  async function add(beside: string, side: string, title: string) {
    await button(page, 'More for “' + beside + '”').click()
    await page.getByRole('menuitem', { name: side }).click()
    await expect(dialog).toHaveAccessibleName(title)
  }
  await add('Start', 'Add a node after it', 'New node after “Start”')
  await name.fill('Build')
  await choose(page, 'Owners', 'Everybody with one of these roles')
  await button(dialog, 'Save').click()
  await expect(dialog).toContainText('Choose a role, or let anybody')
  await pick(page, 'Roles', 'Owner')
  await choose(page, 'Finished when', 'All owners confirm')
  await button(dialog, 'Save').click()
  await expect(dialog).toHaveCount(0)
  const build = graph.getByRole('tab', { name: 'Build' })
  await expect(build).toHaveAttribute('aria-selected', 'true')
  await expect(line).toContainText('All owners confirm')

  await add('Build', 'Add a node beside it', 'New node beside “Build”')
  await name.fill('Check')
  await button(dialog, 'Save').click()
  await expect(dialog).toHaveCount(0)
  await expect(line).toContainText('3 nodes')

  // The check has to wait for the build, and can send it back.
  await button(line, 'Edit').click()
  await pick(page, 'Comes after', 'Start')
  await button(dialog, 'Save').click()
  await expect(dialog).toContainText('Choose at least one node')
  await pick(page, 'Comes after', 'Build')
  await pick(page, 'Work can go back to', 'Build')
  await button(dialog, 'Save').click()
  await expect(dialog).toHaveCount(0)
  expect(flow()).toMatchObject({
    nodes: [
      { name: 'Start', assigneeMode: 'direct', completion: 'any' },
      { name: 'Build', roleIds: ['owner'], completion: 'all' },
      { name: 'Check', returnToNodeIds: [expect.any(String)] },
    ],
    edges: [{ from: expect.any(String) }, { from: expect.any(String) }],
  })

  // What came before a node goes on to what came after it.
  await build.click()
  await button(page, 'More for “Build”').click()
  await page.getByRole('menuitem', { name: 'Remove' }).click()
  await button(page.getByRole('alertdialog'), 'Remove').click()
  await expect(build).toHaveCount(0)
  await expect(line).toContainText('2 nodes')
  await expect(
    graph.getByRole('tab', { selected: true, name: 'Start' }),
  ).toBeInViewport()
  const menu = button(line, 'More for “Start”')
  await expect(menu).toBeFocused()
  await expect(menu).toBeInViewport()
  expect(flow()).toMatchObject({
    nodes: [{ name: 'Start' }, { name: 'Check' }],
    edges: [{ to: expect.any(String) }],
  })
}

async function branches(page: Page) {
  const state = await serveDefinition(page)
  state.draft.fields.push({
    id: 'urgent',
    key: 'urgent',
    name: 'Urgent',
    kind: 'boolean',
  })
  state.draft.types[0]?.fieldBindings.push({ fieldId: 'urgent' })
  state.draft.types[0]?.workflowIds.push('delivery')
  Object.assign(state.draft.types[0] ?? {}, { defaultWorkflowId: 'default' })
  state.draft.workflows.push({
    id: 'delivery',
    key: 'delivery',
    name: 'Delivery',
    initialStatusId: 'open',
    statuses: [],
    transitions: [],
    nodeFlow: {
      startNodeId: 'plan',
      inProgressStatusId: '',
      completedStatusId: '',
      nodes: ['plan', 'build', 'ship'].map((id) => ({
        id,
        name: id,
        assigneeMode: 'direct',
      })),
      edges: [
        { from: 'plan', to: 'build' },
        { from: 'plan', to: 'ship' },
      ],
    },
  })
  const flow = () => state.draft.workflows.at(-1)?.nodeFlow
  const edges = () => flow()?.edges
  await open(page)
  // The type has two workflows, so somebody says which one new items use.
  await button(page, 'Edit “Story”').click()
  const type = page.getByRole('dialog', { name: 'Edit “Story”' })
  await choose(page, 'Workflow of new items', 'Delivery')
  await expect(page.getByRole('listbox')).toHaveCount(0)
  await button(type, 'Save').click()
  await expect(type).toHaveCount(0)
  expect(state.draft.types[0]).toMatchObject({
    workflowIds: ['default', 'delivery'],
    defaultWorkflowId: 'delivery',
  })
  await section(page, 'Workflows').click()
  await button(page, 'Nodes of “Delivery”').click()
  const card = row(page, 'Delivery', 'Workflows').getByRole('tabpanel')
  await button(card, 'Edit').click()
  const dialog = page.getByRole('dialog', { name: 'Edit “plan”' })
  const build = 'Goes on to “build”'
  const ship = 'Goes on to “ship”'

  // Whoever limits both ways leaves nothing for the other items.
  await choose(page, build, 'When a field has a value')
  await expect(page.getByRole('listbox')).toHaveCount(0)
  await choose(page, ship, 'When a field has a value')
  await expect(page.getByRole('listbox')).toHaveCount(0)
  await choose(page, 'The value for the way to “ship”', 'No')
  await expect(page.getByRole('listbox')).toHaveCount(0)
  await button(dialog, 'Save').click()
  await expect(dialog.getByRole('alert')).toContainText(
    'could not leave “plan”',
  )
  await choose(page, ship, 'When no condition holds')
  await expect(page.getByRole('listbox')).toHaveCount(0)
  await button(dialog, 'Save').click()
  await expect(dialog).toHaveCount(0)
  await expect(card).toContainText('build (when “Urgent” is “Yes”)')
  await expect(card).toContainText('ship (otherwise)')
  expect(edges()).toEqual([
    {
      from: 'plan',
      to: 'build',
      condition: { fieldId: 'urgent', equals: true },
    },
    { from: 'plan', to: 'ship', otherwise: true },
  ])

  // Without the condition, both ways are open to every item again.
  await button(card, 'Edit').click()
  await choose(page, build, 'Always')
  await expect(dialog.getByRole('combobox', { name: ship })).toContainText(
    'Always',
  )
  await button(dialog, 'Save').click()
  await expect(dialog).toHaveCount(0)
  expect(edges()).toEqual([
    { from: 'plan', to: 'build' },
    { from: 'plan', to: 'ship' },
  ])

  await button(card, 'Edit').click()
  await dialog.getByRole('textbox', { name: 'Duration in workdays' }).fill('3')
  await dialog
    .getByRole('switch', { name: 'The node ends with a review' })
    .click()
  await dialog.getByRole('textbox', { name: 'Name of “Passed”' }).fill('Ready')
  await choose(page, build, 'After certain conclusions of the review')
  await expect(page.getByRole('listbox')).toHaveCount(0)
  await pick(page, 'Conclusions for the way to “build”', 'Not passed')
  await choose(page, ship, 'When no condition holds')
  await expect(page.getByRole('listbox')).toHaveCount(0)
  await button(dialog, 'Save').click()
  await expect(dialog).toHaveCount(0)
  await expect(card).toContainText('build (after “Not passed”)')
  await expect(card).toContainText('ship (otherwise)')
  const ids = edges()?.at(0)?.conclusionIds
  if (!Array.isArray(ids) || typeof ids[0] !== 'string')
    throw new Error('Missing conclusion for the way to build')
  expect(edges()).toEqual([
    { from: 'plan', to: 'build', conclusionIds: [ids[0]] },
    { from: 'plan', to: 'ship', otherwise: true },
  ])
  expect(flow()).toMatchObject({
    nodes: [
      {
        id: 'plan',
        baseDurationWorkdays: 3,
        conclusion: {
          options: [
            { id: expect.any(String), name: 'Ready', outcome: 'passed' },
            { id: ids[0], name: 'Not passed', outcome: 'failed' },
          ],
        },
      },
      { id: 'build' },
      { id: 'ship' },
    ],
  })

  const ready = flow()?.nodes.at(0)?.conclusion?.options.at(0)?.id
  if (ready === undefined) throw new Error('Missing Ready conclusion')
  const failed = ids[0]
  await button(card, 'Edit').click()
  await choose(page, 'Finished when', 'All owners confirm')
  await expect(page.getByRole('listbox')).toHaveCount(0)
  await choose(page, 'Overall conclusion', 'By rules')
  await expect(page.getByRole('listbox')).toHaveCount(0)
  await choose(page, 'When', 'At least N% of the owners')
  await expect(page.getByRole('listbox')).toHaveCount(0)
  const percent = dialog.getByRole('textbox', { name: 'Percentage (%)' })
  await percent.fill('60')
  await pick(page, 'Choose', 'Not passed')
  await pick(page, 'Choose', 'Ready')
  await choose(page, 'Result is', 'Ready')
  await expect(page.getByRole('listbox')).toHaveCount(0)
  await button(dialog, 'Add rule').click()
  await button(dialog, 'Save').click()
  await expect(dialog).toHaveCount(0)
  const plan = flow()?.nodes.at(0)
  expect(plan?.completion).toBe('all')
  expect(plan?.conclusion).toStrictEqual({
    options: [
      { id: ready, name: 'Ready', outcome: 'passed' },
      { id: failed, name: 'Not passed', outcome: 'failed' },
    ],
    overall: 'rule',
    rules: [
      {
        comparison: 'at_least',
        percent: 60,
        whenOptionIds: [ready],
        optionId: ready,
      },
      { comparison: 'veto', whenOptionIds: [failed], optionId: failed },
    ],
    fallbackOptionId: ready,
  })

  const saved = state.revision
  await button(card, 'Edit').click()
  const first = dialog.getByRole('group', { name: 'Rule 1', exact: true })
  const second = dialog.getByRole('group', { name: 'Rule 2', exact: true })
  await expect(first.getByRole('combobox')).toHaveText([
    'At least 60% of the owners',
    'Ready',
    'Ready',
  ])
  await expect(percent).toHaveValue('60')
  await expect(second.getByRole('combobox')).toHaveText([
    'Any owner',
    'Not passed',
    'Not passed',
  ])
  await expect(dialog.getByRole('combobox', { name: 'Otherwise' })).toHaveText(
    'Ready',
  )
  await button(dialog, 'Remove “Not passed”').click()
  await button(dialog, 'Save').click()
  await expect(dialog.getByRole('alert')).toContainText(
    'Choose the condition for the way to “build” again.',
  )
  expect(state.revision).toBe(saved)
}

async function stepForms(page: Page) {
  const state = await serveDefinition(page)
  for (const [id, name, kind] of [
    ['reason', 'Reason', 'text'],
    ['urgent', 'Urgent', 'boolean'],
  ] as const) {
    state.draft.fields.push({ id, key: id, name, kind })
    state.draft.types[0]?.fieldBindings.push({ fieldId: id })
  }
  const moves = () => state.draft.workflows[0]?.transitions
  const before = moves()
  await open(page)
  await section(page, 'Step forms').click()
  await expect(page.getByText('No step asks for anything yet')).toBeVisible()
  await button(page, 'New step form').click()
  const dialog = page.getByRole('dialog', { name: /^(?:New|Edit) / })
  await dialog.getByRole('textbox', { name: 'Name' }).fill('Why it is done')
  await button(dialog, 'Save').click()
  await expect(dialog).toContainText('Choose a type')
  await choose(page, 'Type of the items', 'Story')
  await button(dialog, 'Save').click()
  await expect(dialog).toContainText('Add at least one field')
  await choose(page, 'Add a field', 'Reason')
  await expect(page.getByRole('listbox')).toHaveCount(0)
  await choose(page, 'When “Reason” is required', 'Required')
  await expect(page.getByRole('listbox')).toHaveCount(0)
  await pick(page, 'Asked at these steps', 'Default: Open → Closed')
  await button(dialog, 'Save').click()
  await expect(dialog).toHaveCount(0)
  const line = row(page, 'Why it is done', 'Step forms')
  await expect(line).toContainText('Asks for 1 field · 1 step')
  const form = state.draft.forms.at(-1)
  expect(form).toMatchObject({
    name: 'Why it is done',
    typeId: 'story',
    context: 'transition',
    fields: [{ fieldId: 'reason', required: true }],
  })
  // Who may make the move stays.
  expect(moves()).toMatchObject([
    { from: 'open', to: 'closed', roleIds: ['owner'], formId: form?.id },
    { from: 'closed', to: 'open' },
  ])

  await button(page, 'More for “Why it is done”').click()
  await page.getByRole('menuitem', { name: 'Remove' }).click()
  await button(page.getByRole('alertdialog'), 'Remove').click()
  await expect(line).toHaveCount(0)
  expect(moves()).toEqual(before)
}

async function access(page: Page) {
  const state = await serveDefinition(page)
  giveFields(state)
  await open(page)
  // There is no room beside the section here, so the links form one row.
  const [before, after] = await Promise.all(
    ['Step forms', 'New items'].map((name) =>
      section(page, name).boundingBox(),
    ),
  )
  if (!before || !after) throw new Error('No link')
  expect(after.y).toBe(before.y)
  expect(after.x).toBeGreaterThanOrEqual(before.x + before.width)
  // Back changes the current section without a click to reveal its link.
  const versions = section(page, 'Versions')
  const link = await versions.elementHandle()
  await versions.click()
  await expect(versions).toHaveAttribute('aria-current', 'page')
  await section(page, 'Types').click()
  await expect(section(page, 'Types')).toHaveAttribute('aria-current', 'page')
  // The strip scrolls by whole pixels, so a sliver of the link may stay outside.
  await expect(versions).not.toBeInViewport({ ratio: 0.95 })
  await page.goBack()
  await expect(versions).toHaveAttribute('aria-current', 'page')
  await expect(versions).toBeInViewport({ ratio: 0.95 })
  expect(
    await versions.evaluate(
      (el, before) => before.isConnected && before === el,
      link,
    ),
  ).toBe(true)
  await section(page, 'Access').click()
  const line = row(page, 'Story', 'Access')
  await expect(line).toContainText('Everybody in the project')
  await button(page, 'Edit “Story”').click()
  const dialog = page.getByRole('dialog', { name: 'Access to “Story”' })
  await dialog.getByRole('radio', { name: 'People who take part' }).click()
  await pick(page, 'Fields for some people only', 'Size')
  await button(dialog, 'Save').click()
  await expect(dialog).toContainText('Choose who can see or change it')
  await pick(page, 'Who can change “Size”', 'Owner')
  await button(dialog, 'Save').click()
  await expect(dialog).toHaveCount(0)
  await expect(line).toContainText('People who take part · 1 limited field')
  await expect(line).toContainText('Changed')
  const type = state.draft.types[0]
  expect(type).toMatchObject({ visibility: 'participants' })
  expect(
    type?.fieldBindings.filter((binding) => 'writeRoleIds' in binding),
  ).toEqual([{ fieldId: 'size', writeRoleIds: ['owner'] }])
}

async function actions(page: Page) {
  const state = await serveDefinition(page)
  await open(page)
  await section(page, 'Actions').click()
  const line = row(page, 'Story', 'Actions')
  await expect(line).toContainText('Usual rights')
  await button(page, 'Edit “Story”').click()
  const dialog = page.getByRole('dialog', { name: 'Actions on “Story”' })
  await choose(page, 'Make new items', 'Only administrators')
  await expect(page.getByRole('listbox')).toHaveCount(0)
  await choose(page, 'Edit items', 'Certain people')
  await expect(page.getByRole('listbox')).toHaveCount(0)
  await button(dialog, 'Save').click()
  await expect(dialog).toContainText('Choose who may do this')
  await dialog
    .getByRole('group', { name: 'Allowed for “Edit items”' })
    .getByRole('checkbox', { name: 'Whoever made the item' })
    .click()
  await pick(page, 'Roles for “Edit items”', 'Owner')
  await button(dialog, 'Save').click()
  await expect(dialog).toHaveCount(0)
  await expect(line).toContainText('2 actions with their own rule')
  await expect(line).toContainText('Changed')
  expect(state.draft.types[0]).toMatchObject({
    color: 'blue',
    actionPolicy: {
      create: {},
      update: { creator: true, roleIds: ['owner'] },
    },
  })
}

async function relations(page: Page) {
  const state = await serveDefinition(page)
  await open(page)
  await section(page, 'Relations').click()
  await expect(page.getByText('No relations yet')).toBeVisible()

  await button(page, 'New relation').click()
  const dialog = page.getByRole('dialog', { name: 'New relation' })
  const name = dialog.getByRole('textbox', { name: 'of the first type' })
  const reverse = dialog.getByRole('textbox', { name: 'of the second type' })
  await name.fill('Tasks')
  await button(dialog, 'Save').click()
  await expect(dialog.getByText('Choose a type', { exact: true })).toHaveCount(
    4,
  )
  await choose(page, 'First type', 'Story')
  // The list of the first field takes a moment to go.
  await expect(page.getByRole('listbox')).toHaveCount(0)
  await choose(page, 'Second type', 'Task')
  await expect(page.getByRole('listbox')).toHaveCount(0)
  await reverse.fill('Story of the task')
  await expect(dialog).toContainText(
    '“Story” shows “Tasks”, and “Task” shows “Story of the task”.',
  )
  await choose(page, 'How many of “Story” one “Task” can have', '1 at most')
  await button(dialog, 'Save').click()
  await expect(dialog).toHaveCount(0)
  await expect(button(page, 'New relation')).toBeFocused()
  const line = row(page, 'Tasks', 'Relations')
  await expect(line).toContainText('Link · New')
  await expect(line).toContainText('Story to Task')
  const [made] = state.draft.relations
  expect(made).toEqual({
    id: made?.id,
    name: 'Tasks',
    reverseName: 'Story of the task',
    sourceTypeId: 'story',
    targetTypeId: 'task',
    targetMax: 1,
  })

  // A parent has any number of children, and a child has one parent.
  await button(page, 'Edit “Tasks”').click()
  await page.getByRole('switch', { name: 'Parent and children' }).click()
  await expect(page.getByRole('combobox', { name: 'How many' })).toHaveCount(0)
  await button(page.getByRole('dialog'), 'Save').click()
  await expect(line).toContainText('Parent and children')
  expect(state.draft.relations).toEqual([{ ...made, hierarchy: true }])

  // A relation without one of its types would lead nowhere.
  await section(page, 'Types').click()
  await button(page, 'More for “Task”').click()
  await page.getByRole('menuitem', { name: 'Remove' }).click()
  await expect(page.getByRole('alertdialog')).toContainText(
    'new item form, step forms, item page and relations',
  )
  await button(page.getByRole('alertdialog'), 'Remove').click()
  await expect(row(page, 'Task', 'Types')).toHaveCount(0)
  expect(state.draft.relations).toEqual([])
}

async function roles(page: Page) {
  const state = await serveDefinition(page)
  await open(page)
  await section(page, 'Roles').click()
  const line = row(page, 'Owner', 'Roles')
  await expect(line).toContainText('One person')
  await expect(line).toContainText('Used by Story')

  await button(page, 'New role').click()
  const dialog = page.getByRole('dialog', { name: 'New role' })
  await button(dialog, 'Save').click()
  await expect(dialog).toContainText('Enter a name')
  await dialog.getByRole('textbox', { name: 'Name' }).fill('Reviewer')
  await choose(page, 'Used by', 'Story')
  await page.keyboard.press('Escape')
  await dialog.getByRole('switch', { name: 'Several people' }).click()
  await button(dialog, 'Save').click()
  await expect(dialog).toHaveCount(0)
  await expect(button(page, 'New role')).toBeFocused()
  const added = row(page, 'Reviewer', 'Roles')
  await expect(added).toContainText('Several people · New')
  expect(state.draft.types[0]).toMatchObject({
    roleIds: ['owner', expect.any(String)],
  })

  // Rights still name the role that goes, so publishing says what to change first.
  await button(page, 'More for “Owner”').click()
  await page.getByRole('menuitem', { name: 'Remove' }).click()
  await button(page.getByRole('alertdialog'), 'Remove').click()
  await expect(line).toHaveCount(0)
  state.noChanges = true
  state.issues = [
    {
      code: 'invalid_project_transition_role',
      message: '',
      location: { name: 'Default' },
    },
  ]
  await button(page, 'Review and publish').click()
  const review = page.getByRole('dialog', { name: 'Publish changes' })
  await expect(review).toContainText('A move is meant for a role')
  await expect(review.getByRole('region', { name: 'What changes' })).toHaveText(
    'Nothing here changed.',
  )
  await expect(button(review, 'Publish')).toBeDisabled()
}

// Stories get a few fields.
function giveFields(state: Awaited<ReturnType<typeof serveDefinition>>) {
  for (const one of [state.draft, state.published]) {
    one.fields.push(
      { id: 'goal', key: 'goal', name: 'Goal', kind: 'text' },
      { id: 'urgent', key: 'urgent', name: 'Urgent', kind: 'boolean' },
    )
    Object.assign(one.types[0] ?? {}, {
      fieldBindings: ['size', 'goal', 'urgent'].map((fieldId) => ({ fieldId })),
    })
  }
}

async function newItems(page: Page) {
  const state = await serveDefinition(page)
  giveFields(state)
  await open(page)
  await section(page, 'New items').click()
  const line = row(page, 'Story', 'New items')
  await expect(line).toContainText('Shows every field of the type')

  await button(page, 'Edit “Story”').click()
  const dialog = page.getByRole('dialog', { name: 'New items of “Story”' })
  const own = dialog.getByRole('switch', { name: 'Choose what to ask for' })
  await own.click()
  await button(dialog, 'Remove “Size”').click()
  await choose(page, 'Add a field', 'Size')
  const size = dialog.getByRole('combobox', { name: 'When “Size” is required' })
  await expect(size).toBeFocused()
  await expect(size).toBeInViewport({ ratio: 1 })
  await button(dialog, 'Remove “Size”').click()
  await choose(page, 'When “Goal” is required', 'Required if…')
  await expect(
    dialog.getByRole('combobox', { name: 'The value that makes “Goal”' }),
  ).toHaveText('Yes')
  await button(dialog, 'When “Goal” shows or can be changed').click()
  await page
    .getByRole('menuitemcheckbox', { name: 'Make read-only if…' })
    .click()
  await page.keyboard.press('Escape')
  await choose(page, 'The value that makes “Goal” read-only', 'No')
  await choose(page, 'Roles that need somebody', 'Owner')
  await page.keyboard.press('Escape')
  await button(dialog, 'Save').click()
  await expect(dialog).toHaveCount(0)
  await expect(button(page, 'Edit “Story”')).toBeFocused()
  await expect(line).toContainText('Asks for 2 fields')
  await expect(line).toContainText('Changed')
  expect(state.draft.forms.at(-1)).toMatchObject({
    context: 'create',
    fields: [
      {
        fieldId: 'goal',
        requiredWhen: { fieldId: 'urgent', equals: true },
        readOnlyWhen: { fieldId: 'urgent', equals: false },
      },
      { fieldId: 'urgent' },
    ],
    requiredRoleIds: ['owner'],
  })

  // Without the field that decides, somebody has to choose again.
  await button(page, 'Edit “Story”').click()
  await button(dialog, 'Remove “Urgent”').click()
  await button(dialog, 'Save').click()
  await expect(dialog).toContainText('Choose again when “Goal” is required')
  await own.click()
  await button(dialog, 'Save').click()
  await expect(dialog).toHaveCount(0)
  await expect(line).toContainText('Shows every field of the type')
  expect(state.draft.forms).toHaveLength(start.forms.length)
  expect(state.draft.types[0]).not.toHaveProperty('createFormId')
}

async function defaults(page: Page) {
  const state = await serveDefinition(page)
  giveFields(state)
  const options = [
    { id: 'low', label: 'Low' },
    { id: 'high', label: 'High' },
  ]
  const risk = { fieldId: 'risk', required: true }
  const outdated = { ...risk, defaultValue: 'removed' }
  for (const one of [state.draft, state.published]) {
    one.fields.push({
      id: risk.fieldId,
      key: 'risk',
      name: 'Risk',
      kind: 'select',
      options,
    })
    one.types[0]?.fieldBindings.push(one === state.draft ? outdated : risk)
  }
  await open(page)
  await section(page, 'Default values').click()
  await expect(page).toHaveURL('/s/design/p/apollo/settings?section=defaults')
  const line = row(page, 'Story', 'Default values')
  const edit = button(line, 'Edit “Story”')
  await edit.click()
  const dialog = page.getByRole('dialog', { name: 'Default values for Story' })
  const goal = dialog.getByRole('textbox', { name: 'Goal', exact: true })
  const urgent = dialog.getByRole('combobox', { name: 'Urgent', exact: true })
  const choice = dialog.getByRole('combobox', { name: 'Risk', exact: true })
  await expect(choice).toHaveText('Unavailable option')
  await button(dialog, 'Save').click()
  await expect(dialog).toContainText('Risk: An option is unavailable')
  await button(dialog, 'Clear').click()
  await expect(button(dialog, 'Clear')).toHaveCount(0)
  await expect(choice).toHaveText('No default')
  await expect(choice).toBeFocused()
  await expect(choice).toBeInViewport({ ratio: 1 })
  await expect(urgent).toHaveText('No default')
  await goal.fill('Ship a sample')
  await choose(page, 'Risk', 'Low')
  await expect(page.getByRole('listbox')).toHaveCount(0)
  await choose(page, 'Urgent', 'No')
  await expect(page.getByRole('listbox')).toHaveCount(0)
  await button(dialog, 'Save').click()
  await expect(dialog).toHaveCount(0)
  await expect(edit).toBeFocused()
  await expect(edit).toBeInViewport()
  await expect(line).toContainText('3 defaults')
  await expect(line).toContainText('Changed')
  const bindings = () => state.draft.types[0]?.fieldBindings
  expect(bindings()).toEqual([
    { fieldId: 'size' },
    { fieldId: 'goal', defaultValue: 'Ship a sample' },
    { fieldId: 'urgent', defaultValue: false },
    { ...risk, defaultValue: 'low' },
  ])

  await edit.click()
  await expect(goal).toHaveValue('Ship a sample')
  await expect(choice).toHaveText('Low')
  await expect(urgent).toHaveText('No')
  await choose(page, 'Urgent', 'No default')
  await expect(page.getByRole('listbox')).toHaveCount(0)
  await expect(urgent).toHaveText('No default')
  await button(dialog, 'Save').click()
  await expect(dialog).toHaveCount(0)
  await expect(line).toContainText('2 defaults')
  expect(bindings()).toEqual([
    { fieldId: 'size' },
    { fieldId: 'goal', defaultValue: 'Ship a sample' },
    { fieldId: 'urgent' },
    { ...risk, defaultValue: 'low' },
  ])

  await edit.click()
  await goal.clear()
  await choice.click()
  await button(page, 'Clear selection').click()
  await expect(page.getByRole('listbox')).toHaveCount(0)
  await expect(choice).toHaveText('No default')
  await button(dialog, 'Save').click()
  await expect(dialog).toHaveCount(0)
  await expect(line).toContainText('0 defaults')
  await expect(line).not.toContainText('Changed')
  expect(bindings()).toEqual(state.published.types[0]?.fieldBindings)
}

async function itemPage(page: Page) {
  const state = await serveDefinition(page)
  giveFields(state)
  for (const one of [state.draft, state.published])
    one.types[1]?.fieldBindings.push({ fieldId: 'sum' })
  await open(page)
  await section(page, 'Item page').click()
  await button(page, 'Edit “Task”').click()
  const task = page.getByRole('dialog', { name: 'Page of “Task”' })
  await task.getByRole('switch').click()
  await button(task, 'Remove “Size”').click()
  // The server computes Total, so it has no control for when it is required.
  const total = button(task, 'Remove “Total”')
  await expect(total).toBeFocused()
  await expect(total).toBeInViewport({ ratio: 1 })
  await total.click()
  await choose(page, 'Add a field', 'Size')
  await choose(page, 'Add a field', 'Total')
  await expect(total).toBeFocused()
  await expect(total).toBeInViewport({ ratio: 1 })
  await button(task, 'Cancel').click()
  await expect(task).toHaveCount(0)
  const line = row(page, 'Story', 'Item page')
  await expect(line).toContainText('Shows every field of the type')

  await button(page, 'Edit “Story”').click()
  const dialog = page.getByRole('dialog', { name: 'Page of “Story”' })
  await dialog.getByRole('switch').click()
  await button(dialog, 'Add group').click()
  const name = dialog.getByRole('textbox')
  await expect(name).toBeFocused()
  await button(dialog, 'Save').click()
  await expect(dialog).toContainText('Put a group above “Size”')
  await name.fill('Planning')
  const move = button(dialog, 'Move Planning')
  await move.press('ArrowUp')
  await move.press('ArrowUp')
  await move.press('ArrowUp')
  await button(dialog, 'Add tab').click()
  await dialog.getByRole('textbox').last().fill('Later')
  await button(dialog, 'Save').click()
  await expect(dialog.getByRole('alert')).toBeInViewport()
  await expect(dialog.getByRole('alert')).toContainText(
    '“Later” is empty. Put a group below it',
  )
  // The form is higher than the window now. It scrolls, and nothing in it gets smaller.
  expect(
    await dialog
      .getByRole('switch')
      .evaluate((own) => own.scrollHeight - own.clientHeight),
  ).toBe(0)
  await button(dialog, 'Remove “Later”').click()
  await button(dialog, 'Save').click()
  await expect(dialog).toHaveCount(0)
  await expect(button(page, 'Edit “Story”')).toBeFocused()
  await expect(line).toContainText('Shows 3 fields')
  expect(state.draft.forms.at(-1)).toMatchObject({
    context: 'detail',
    detailLayout: {
      tabs: [
        {
          name: 'Details',
          groups: [{ name: 'Planning', fieldIds: ['size', 'goal', 'urgent'] }],
        },
      ],
    },
  })
}

async function versions(page: Page) {
  const state = await serveDefinition(page)
  const publishedAt = '2026-11-02T09:30:00Z'
  state.releases = [
    { ...state.releases[0], revision: 3, workflowUpgradeState: 'paused' },
    {
      revision: 2,
      publishedAt,
      workflowUpgradeState: 'finished',
      restoredFromRevision: 1,
    },
    { revision: 1, publishedAt },
  ]
  await open(page)
  await section(page, 'Versions').click()
  await expect(row(page, 'Version 3', 'Versions')).toContainText('In use')
  await expect(button(page, 'More for version 3')).toHaveCount(0)

  await button(page, 'Changes in version 2').click()
  const line = row(page, 'Version 2', 'Versions')
  await expect(line).toContainText('from version 1')
  await expect(line).toContainText('Risk')
  await expect(line).toContainText('calendar · reordered')
  await expect(line).toContainText('9 items moved to their new workflow')
  await expect(line).toContainText('2 items kept their workflow')
  expect(state.compared).toEqual([{ fromRevision: 1, toRevision: 2 }])
  await button(page, 'Changes in version 1').click()
  await expect(page.getByText('This is the first version')).toBeVisible()
  await button(page, 'Changes in version 3').click()
  const current = row(page, 'Version 3', 'Versions')
  await expect(current).toContainText('paused')
  await expect(current).toContainText('9 items moved to their new workflow')

  await button(page, 'More for version 2').click()
  await page.getByRole('menuitem', { name: 'Use as draft' }).click()
  const question = page.getByRole('alertdialog')
  await expect(question).toContainText('Nothing changes for others')
  await button(question, 'Use as draft').click()
  await expect(question).toHaveCount(0)
  await expect(page.getByText('Version 2 is the draft now')).toBeVisible()
  await expect(button(page, 'More for version 2')).toBeFocused()
  expect(state.restored).toEqual(['2'])
}

async function closed(page: Page) {
  await page.goto('/s/design/p/apollo', { waitUntil: 'commit' })
  await expect(button(page, 'Members')).toBeVisible(firstPage)
  await expect(button(page, 'Settings')).toHaveCount(0)
  await page.goto('/s/design/p/apollo/settings', { waitUntil: 'commit' })
  await expect(
    page.getByText('Only project administrators can change settings'),
  ).toBeVisible(firstPage)
}

export const projectSettingsFlows = [
  ['an administrator adds a field and publishes it', 'admin', publish],
  ['an administrator adds, retires and removes types', 'admin', kinds],
  [
    'an administrator changes a workflow and moves its items',
    'admin',
    workflows,
  ],
  ['an administrator builds a workflow of nodes', 'admin', nodes],
  ['an administrator says which way an item takes', 'admin', branches],
  ['an administrator adds a role and removes another', 'admin', roles],
  ['an administrator says how items belong together', 'admin', relations],
  ['an administrator says who sees and changes what', 'admin', access],
  ['an administrator says who may do what with items', 'admin', actions],
  ['an administrator says what a step asks for', 'admin', stepForms],
  ['an administrator chooses what a new item asks for', 'admin', newItems],
  [
    'an administrator sets and clears defaults for new items',
    'admin',
    defaults,
  ],
  ['an administrator orders the navigation of a project', 'admin', navigation],
  ['an administrator arranges the page of an item', 'admin', itemPage],
  ['an administrator goes back to an earlier version', 'admin', versions],
  ['a draft survives other administrators and refusals', 'admin', recover],
  ['an editor cannot change what a project tracks', 'editor', closed],
] as const
