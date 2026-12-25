import { expect, it, vi } from 'vitest'
import { bringLater, createTexts } from '../../packages/i18n/src/catalog'

const settled = () => new Promise((resolve) => setTimeout(resolve, 0))

it('adds the texts that come later', async () => {
  const texts = createTexts('en', { first: 'First' })
  const later = bringLater(texts, () => Promise.resolve({ more: 'More' }))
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
  const later = bringLater(createTexts('en', {}), read)
  await settled()
  expect(read).toHaveBeenCalledOnce()
  const arrival = later()
  expect(read).toHaveBeenCalledTimes(2)
  arrival?.wait()
  await expect(arrival?.arriving).rejects.toThrow('off')
  // The page shows this failure. Another try would never let it do so.
  expect(later()).toBe(arrival)
  expect(read).toHaveBeenCalledTimes(2)
})
