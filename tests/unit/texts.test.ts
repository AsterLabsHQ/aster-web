import { expect, it, vi } from 'vitest'
import {
  bringLater,
  createTexts,
  listText,
} from '../../packages/i18n/src/catalog'
import { loadTexts } from '../../packages/i18n/src/index'

it('adds the texts that come later', async () => {
  const texts = createTexts('en', { first: 'First' })
  const read = vi.fn(() => Promise.resolve({ more: 'More' }))
  const later = bringLater(texts, read, 'now')
  expect(read).toHaveBeenCalledOnce()
  expect(later()).toBeDefined()
  expect(texts.instance.t('more')).toBe('more')
  await later()?.arriving
  expect(later()).toBeUndefined()
  expect(['first', 'more'].map((key) => texts.instance.t(key))).toEqual([
    'First',
    'More',
  ])
})

it('tries again until something on the screen says that they are missing', async () => {
  const read = vi.fn(() => Promise.reject<Record<string, string>>(Error('off')))
  const later = bringLater(createTexts('en', {}), read, 'now')
  expect(read).toHaveBeenCalledOnce()
  await expect(later()?.arriving).rejects.toThrow('off')
  const arrival = later()
  expect(read).toHaveBeenCalledTimes(2)
  arrival?.wait()
  await expect(arrival?.arriving).rejects.toThrow('off')
  // The page shows this failure. Another try would never let it do so.
  expect(later()).toBe(arrival)
  expect(read).toHaveBeenCalledTimes(2)
})

it('reads a group on demand once, even when two parts need it at once', async () => {
  const texts = createTexts('en', {})
  const read = vi.fn(() => Promise.resolve({ more: 'More' }))
  const later = bringLater(texts, read, 'on-demand')
  expect(read).not.toHaveBeenCalled()
  const first = later()
  first?.wait()
  expect(later()).toBe(first)
  expect(read).toHaveBeenCalledOnce()
  await first?.arriving
  expect(texts.instance.t('more')).toBe('More')
  expect(later()).toBeUndefined()
  expect(read).toHaveBeenCalledOnce()
})

it('brings each group in the language of its own page', async () => {
  const failed = () => Error('offline')
  const en = await loadTexts('en', failed)
  const zh = await loadTexts('zh-CN', failed)
  await en.later.get('items')?.()?.arriving
  await zh.later.get('items')?.()?.arriving
  expect(en.instance.t('inboxUnread')).toBe('Unread')
  expect(en.instance.t('importTitle')).toBe('Import items')
  expect(en.instance.t('exportTitle')).toBe('Export')
  expect(en.instance.exists('exportReady')).toBe(false)
  await zh.later.get('record-files')?.()?.arriving
  expect(zh.instance.t('exportReady')).toBe('导出已完成')
  expect(en.instance.exists('exportReady')).toBe(false)
  await en.later.get('record-files')?.()?.arriving
  expect(en.instance.t('exportReady')).toBe('Export ready')
  expect(en.instance.exists('accessAsk')).toBe(false)
  await en.later.get('space-settings')?.()?.arriving
  expect(en.instance.t('accessAsk')).toBe('Request access')
  expect(zh.instance.t('inboxUnread')).toBe('未读')
  expect(en.instance.exists('sections')).toBe(false)
  expect(en.instance.exists('deviceThis')).toBe(false)
  await zh.later.get('account')?.()?.arriving
  expect(zh.instance.exists('deviceThis')).toBe(true)
  expect(zh.instance.exists('preferenceAddress')).toBe(true)
  expect(en.instance.exists('preferenceAddress')).toBe(false)
  await en.later.get('account')?.()?.arriving
  expect(en.instance.t('deviceThis')).toBe('This device')
  await zh.later.get('settings')?.()?.arriving
  expect(zh.instance.t('sections')).toBe('设置分区')
  expect(en.instance.exists('sections')).toBe(false)
  await en.later.get('settings')?.()?.arriving
  expect(en.instance.t('sections')).toBe('Sections of the settings')
})

it('makes every group available to examples in both languages', async () => {
  const { textsOf } = await import('../../packages/i18n/src/stories')
  const en = textsOf('en').instance
  const zh = textsOf('zh-CN').instance
  expect(en.t('inboxUnread')).toBe('Unread')
  expect(en.t('exportReady')).toBe('Export ready')
  expect(zh.t('exportReady')).toBe('导出已完成')
  expect(en.t('accessAsk')).toBe('Request access')
  expect(en.t('sections')).toBe('Sections of the settings')
  expect(zh.t('inboxUnread')).toBe('未读')
  expect(zh.t('sections')).toBe('设置分区')
})

it('reports the failure of one group and still brings the others', async () => {
  const failure = Error('could not load texts')
  vi.doMock('../../packages/i18n/src/en-settings', () => {
    throw Error('offline')
  })
  try {
    const texts = await loadTexts('en', () => failure)
    const settings = texts.later.get('settings')?.()
    settings?.wait()
    await expect(settings?.arriving).rejects.toBe(failure)
    await texts.later.get('items')?.()?.arriving
    expect(texts.instance.t('inboxUnread')).toBe('Unread')
    expect(texts.later.get('items')?.()).toBeUndefined()
    expect(texts.later.get('settings')?.()).toBe(settings)
  } finally {
    vi.doUnmock('../../packages/i18n/src/en-settings')
  }
})

it('puts a mark between names in both languages', () => {
  const names = ['A', 'B', 'C']
  expect(listText('en')(names)).toBe('A, B, C')
  expect(listText('zh-CN')(names)).toBe('A、B、C')
})
