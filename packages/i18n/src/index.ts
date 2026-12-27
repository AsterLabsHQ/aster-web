import {
  addTexts,
  bringLater,
  createTexts,
  useLocale,
  type Locale,
  type Texts as Catalog,
} from './catalog'
import { currentDay, momentTexts } from './moments'
import startEn from './start/en.json'
import startZh from './start/zh-CN.json'

export { LocaleProvider, useListText, useLocale } from './catalog'
export type { Locale } from './catalog'
type Groups = Awaited<ReturnType<typeof loadTexts>>['later']
export type Texts = Catalog<Parameters<Groups['get']>[0]>

const start = { en: startEn, 'zh-CN': startZh }
const english = createTexts('en', start.en)
const chinese = createTexts('zh-CN', start['zh-CN'])
// Enough to say that the app is starting, or why it cannot.
export const startTexts = (locale: Locale) =>
  locale === 'en' ? english : chinese

type ReadFile = () => Promise<{ default: Readonly<Record<string, string>> }>
const first = {
  en: () => import('./en'),
  'zh-CN': () => import('./zh-CN'),
}

// `failed`: what a part of the app throws when its texts do not come.
export async function loadTexts(locale: Locale, failed: () => Error) {
  const texts = createTexts(locale, start[locale])
  function group(when: 'now' | 'on-demand', read: ReadFile) {
    return bringLater(
      texts,
      async () => {
        try {
          return (await read()).default
        } catch {
          throw failed()
        }
      },
      when,
    )
  }
  const later = new Map([
    [
      'metrics',
      group('on-demand', () =>
        locale === 'en' ? import('./en-metrics') : import('./zh-CN-metrics'),
      ),
    ],
    [
      'item-workflow',
      group('on-demand', () =>
        locale === 'en'
          ? import('./en-item-workflow')
          : import('./zh-CN-item-workflow'),
      ),
    ],
    [
      'field-settings',
      group('on-demand', () =>
        locale === 'en'
          ? import('./en-field-settings')
          : import('./zh-CN-field-settings'),
      ),
    ],
    [
      'panoramas',
      group('on-demand', () =>
        locale === 'en'
          ? import('./en-panoramas')
          : import('./zh-CN-panoramas'),
      ),
    ],
    [
      'organization',
      group('on-demand', () =>
        locale === 'en'
          ? import('./en-organization')
          : import('./zh-CN-organization'),
      ),
    ],
    [
      'automation',
      group('on-demand', () =>
        locale === 'en'
          ? import('./en-automation')
          : import('./zh-CN-automation'),
      ),
    ],
    [
      'items',
      group('now', () =>
        locale === 'en' ? import('./en-items') : import('./zh-CN-items'),
      ),
    ],
    [
      'bulk',
      group('on-demand', () =>
        locale === 'en' ? import('./en-bulk') : import('./zh-CN-bulk'),
      ),
    ],
    [
      'record-files',
      group('on-demand', () =>
        locale === 'en'
          ? import('./en-record-files')
          : import('./zh-CN-record-files'),
      ),
    ],
    [
      'space-settings',
      group('on-demand', () =>
        locale === 'en'
          ? import('./en-space-settings')
          : import('./zh-CN-space-settings'),
      ),
    ],
    [
      'account',
      group('on-demand', () =>
        locale === 'en' ? import('./en-account') : import('./zh-CN-account'),
      ),
    ],
    [
      'settings',
      group('on-demand', () =>
        locale === 'en' ? import('./en-settings') : import('./zh-CN-settings'),
      ),
    ],
  ] as const)
  addTexts(texts, (await first[locale]()).default)
  return { ...texts, later }
}

export { currentDay }
export function useMomentTexts(today: ReturnType<typeof currentDay>) {
  return momentTexts(useLocale(), today)
}
