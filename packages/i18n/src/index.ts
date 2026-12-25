import {
  addTexts,
  bringLater,
  createTexts,
  useLocale,
  type Locale,
} from './catalog'
import { currentDay, momentTexts } from './moments'
import startEn from './start/en.json'
import startZh from './start/zh-CN.json'

export { LocaleProvider, useLocale } from './catalog'
export type { Locale, Texts } from './catalog'

const start = { en: startEn, 'zh-CN': startZh }
const english = createTexts('en', start.en)
const chinese = createTexts('zh-CN', start['zh-CN'])
// Enough to say that the app is starting, or why it cannot.
export const startTexts = (locale: Locale) =>
  locale === 'en' ? english : chinese

// Everything else. A person loads only their own language, in two files at once: what the
// first page and its frame need, and the texts of the parts that load when somebody goes
// there. Nobody waits for the second one before.
const files = {
  en: {
    first: async () => (await import('./en')).default,
    later: async () => (await import('./en-later')).default,
  },
  'zh-CN': {
    first: async () => (await import('./zh-CN')).default,
    later: async () => (await import('./zh-CN-later')).default,
  },
}
// `failed`: what a part of the app throws when its texts do not come.
export async function loadTexts(locale: Locale, failed: () => Error) {
  const { first, later } = files[locale]
  const texts = createTexts(locale, start[locale])
  const arriving = bringLater(texts, async () => {
    try {
      return await later()
    } catch {
      throw failed()
    }
  })
  addTexts(texts, await first())
  return { ...texts, later: arriving }
}

export { currentDay }
export function useMomentTexts(today: ReturnType<typeof currentDay>) {
  return momentTexts(useLocale(), today)
}
