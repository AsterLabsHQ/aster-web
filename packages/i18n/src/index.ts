import { createTexts, useLocale, type Locale } from './catalog'
import { currentDay, momentTexts } from './moments'
import startEn from './start/en.json'
import startZh from './start/zh-CN.json'

export { LocaleProvider, useLocale } from './catalog'
export type { Locale, Texts } from './catalog'

const start = { en: startEn, zh: startZh }
const english = createTexts('en', start.en)
const chinese = createTexts('zh-CN', start.zh)
// Enough to say that the app is starting, or why it cannot.
export const startTexts = (locale: Locale) =>
  locale === 'en' ? english : chinese

// Everything else. A person loads only their own language.
const readEnglish = async () => (await import('./en')).default
const readChinese = async () => (await import('./zh-CN')).default
export async function loadTexts(locale: Locale) {
  return locale === 'en'
    ? createTexts(locale, { ...start.en, ...(await readEnglish()) })
    : createTexts(locale, { ...start.zh, ...(await readChinese()) })
}

export { currentDay }
export function useMomentTexts(today: ReturnType<typeof currentDay>) {
  return momentTexts(useLocale(), today)
}
