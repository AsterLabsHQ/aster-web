import { expect, type Page } from '@playwright/test'
import { base, serveAutomation } from './automation-server'
import { recordId } from './records'

const channels = '/open/v1/projects/apollo/notification-channels'
const channel = { id: recordId, kind: 'webhook', name: 'Release updates' }
const message: (typeof base.actions)[number] = {
  kind: 'send_channel_message',
  channelId: channel.id,
  notificationTemplate: {
    title: 'Release review',
    paragraphs: ['First', 'Second'],
    fields: [{ fieldId: 'size', label: 'Points' }],
  },
}
const calendar = {
  frequency: 'week',
  every: 1,
  weekday: 1,
  localTime: '09:00',
  timeZone: 'Asia/Shanghai',
  startDate: '2026-12-21',
} as const
const arrive = { timeout: 20_000 }

async function edit(page: Page, saved: typeof base) {
  const state = await serveAutomation(page, saved)
  await page.route(channels, (route) =>
    route.fulfill({ json: { items: [channel] } }),
  )
  await page.goto('/s/design/p/apollo/settings?section=automation', {
    waitUntil: 'commit',
  })
  const launch = page.getByRole('button', {
    name: 'Open ' + saved.name,
    exact: true,
  })
  if (saved.trigger.collection)
    await expect(page.getByRole('list', { name: 'Rules' })).toContainText(
      'Every Monday at 09:00, Asia/Shanghai',
      arrive,
    )
  await launch.click(arrive)
  const dialog = page.getByRole('dialog', { name: 'Edit ' + saved.name })
  await expect(dialog.getByRole('textbox', { name: 'Rule name' })).toBeFocused()
  const text = (name: string) =>
    dialog.getByRole('textbox', { name, exact: true })
  const pick = async (name: string, value: string) => {
    await dialog.getByRole('combobox', { name, exact: true }).click()
    await page.getByRole('option', { name: value, exact: true }).click()
  }
  return {
    state,
    dialog,
    launch,
    text,
    pick,
    save: dialog.getByRole('button', { name: 'Save', exact: true }),
  }
}

async function date(page: Page) {
  const trigger: typeof base.trigger = {
    eventType: 'work_item.date_reached',
    typeId: 'story',
    deadline: {
      source: 'planned_due_date',
      offsetDays: -2,
      timeZone: 'Asia/Shanghai',
      localTime: '08:00',
      recurrence: {
        everyDays: 3,
        stopWhen: [{ fieldId: 'size', operator: 'gt', value: 5 }],
      },
    },
  }
  const { state, dialog, launch, text, pick, save } = await edit(page, {
    ...base,
    trigger,
  })
  await expect(text('Local time')).toHaveValue('08:00')
  await expect(text('Days from date')).toHaveValue('-2')
  await expect(text('Repeat every (days)')).toHaveValue('3')
  await expect(text('Value')).toHaveValue('5')
  await pick('Add step', 'Send to a channel')
  await pick('Channel', 'Release updates · Webhook')
  await text('Notification title').fill('Review')
  await text('Message, one paragraph per line').fill('Soon\nPlease check')
  await text('Local time').fill('24:00')
  await save.click()
  await expect(text('Local time')).toHaveAttribute('aria-invalid', 'true')
  expect(state.writes).toEqual([])
  await text('Local time').fill('09:00')
  await save.click()
  await expect(dialog).toHaveCount(0)
  await expect(launch).toBeFocused()
  expect(state.writes).toMatchObject([
    {
      expectedRevision: 7,
      trigger: {
        ...trigger,
        deadline: { ...trigger.deadline, localTime: '09:00' },
      },
      actions: [
        ...base.actions,
        {
          kind: 'send_channel_message',
          channelId: channel.id,
          notificationTemplate: {
            title: 'Review',
            paragraphs: ['Soon', 'Please check'],
          },
        },
      ],
    },
  ])
  await expect(page.getByRole('list', { name: 'Rules' })).toContainText(
    '09:00, Asia/Shanghai',
  )
  await expect(page.getByRole('list', { name: 'Rules' })).toContainText(
    'send a message to Release updates',
  )
}

async function missing(page: Page) {
  const lost = '01981f3e-7b52-7d3a-9c41-3f2b6a1d5e99'
  const { state, dialog, pick, text, save } = await edit(page, {
    ...base,
    actions: [{ ...message, channelId: lost }],
  })
  await expect(
    dialog.getByRole('combobox', { name: 'Channel', exact: true }),
  ).toContainText('Removed or disabled channel')
  await expect(dialog).not.toContainText(lost)
  await save.click()
  await expect(dialog).toContainText('The channel was removed or disabled.')
  expect(state.writes).toEqual([])
  await pick('Channel', 'Release updates · Webhook')
  await expect(text('Label in the notification')).toHaveValue('Points')
  await expect(text('Message, one paragraph per line')).toHaveValue(
    'First\nSecond',
  )
  await save.click()
  await expect(dialog).toHaveCount(0)
  expect(state.writes.map((input) => input.actions)).toEqual([[message]])
}

async function collection(page: Page) {
  const trigger: typeof base.trigger = {
    eventType: 'automation.collection_scheduled',
    typeId: 'story',
    collection: {
      ...calendar,
      filters: [
        {
          kind: 'status',
          operator: 'in',
          workflowId: 'default',
          statusIds: ['open'],
        },
        {
          kind: 'date_window',
          source: 'planned_due_date',
          fromDays: -1,
          toDays: 3,
        },
      ],
    },
  }
  const saved = { ...base, trigger }
  const { state, dialog, text, save, pick } = await edit(page, saved)
  const trial =
    '/open/v1/projects/apollo/automation-rules/' +
    base.id +
    '/collection-preview'
  await page.route(trial + '?*', (route) => {
    expect(
      new URL(route.request().url()).searchParams.get('expectedRevision'),
    ).toBe('7')
    return route.fulfill({
      json: {
        nextScheduledFor: '2026-12-21T01:00:00Z',
        samples: [{ recordId, title: 'Finish designs' }],
        truncated: false,
      },
    })
  })
  await dialog.getByRole('button', { name: 'Try rule' }).click()
  await expect(
    dialog.getByRole('list', { name: 'Matching items' }),
  ).toContainText('Finish designs')
  await expect(dialog).toContainText('09:00 (Asia/Shanghai)')
  await pick('Day of the week', 'Tuesday')
  await text('Local time').fill('12:40')
  state.rule = { ...saved, revision: 8, name: 'Other change' }
  await save.click()
  await expect(dialog).toContainText('Other change')
  await expect(dialog).toContainText('Every Monday at 09:00, Asia/Shanghai')
  await expect(text('Local time')).toHaveValue('12:40')
  await expect(save).toBeDisabled()
  await dialog.getByRole('button', { name: 'Show rule' }).click()
  await expect(
    dialog.getByRole('textbox', {
      name: 'Local time',
      exact: true,
      disabled: true,
    }),
  ).toHaveValue('09:00')
  expect(state.writes.map((input) => input.trigger)).toEqual([
    {
      ...trigger,
      collection: { ...trigger.collection, weekday: 2, localTime: '12:40' },
    },
  ])
}

async function recurring(page: Page) {
  const trigger: typeof base.trigger = {
    eventType: 'automation.recurring_scheduled',
    schedule: calendar,
  }
  const actions: typeof base.actions = [
    {
      kind: 'send_metric_digest',
      memberIds: ['maya'],
      charts: [
        {
          kind: 'project_view',
          projectId: 'apollo',
          viewId: 'main',
          chartId: recordId,
        },
      ],
    },
  ]
  const { dialog, text, save, state } = await edit(page, {
    ...base,
    trigger,
    actions,
  })
  await expect(dialog).toContainText('Send a metrics digest')
  await expect(
    dialog.getByRole('combobox', { name: 'Event', exact: true }),
  ).toBeDisabled()
  await expect(
    dialog.getByRole('button', { name: 'Add condition' }),
  ).toHaveCount(0)
  await expect(dialog.getByRole('combobox', { name: 'Add step' })).toHaveCount(
    0,
  )
  await text('Repeat every').fill('2')
  await save.click()
  await expect(dialog).toHaveCount(0)
  expect(
    state.writes.map((input) => ({
      trigger: input.trigger,
      conditions: input.conditions,
      actions: input.actions,
    })),
  ).toEqual([
    {
      trigger: { ...trigger, schedule: { ...calendar, every: 2 } },
      conditions: [],
      actions,
    },
  ])
}

export const automationScheduleFlows = [
  ['a date rule keeps its repeat and sends a channel message', 'admin', date],
  [
    'a missing channel stays selected until an administrator replaces it',
    'admin',
    missing,
  ],
  [
    'a weekly collection uses a local time and keeps its filters during a conflict',
    'admin',
    collection,
  ],
  [
    'a recurring rule changes its schedule and preserves the digest',
    'admin',
    recurring,
  ],
] as const
