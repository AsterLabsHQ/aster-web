import { createInstance } from 'i18next'
import { createElement, type ReactNode } from 'react'
import { I18nextProvider, useTranslation } from 'react-i18next'

export type Locale = 'en' | 'zh-CN'
type Texts = Readonly<Record<string, string>>

// The keys that take no values. A count has one key for each of its forms.
export type Plain<Keys, Variables> = Exclude<
  Keys,
  keyof Variables | `${keyof Variables & string}_${'one' | 'other'}`
>
type Args<Message, Variables> =
  [Message] | { [K in keyof Variables]: [K, Variables[K]] }[keyof Variables]

function messages(lng: Locale, translation: Texts) {
  const instance = createInstance()
  void instance.init({
    lng,
    resources: { [lng]: { translation } },
    initAsync: false,
    fallbackLng: false,
    interpolation: { escapeValue: false },
  })
  return instance
}

export function createCatalog<Message extends string, Variables>(
  texts: Readonly<Record<Locale, Texts>>,
) {
  const catalogs = {
    en: messages('en', texts.en),
    'zh-CN': messages('zh-CN', texts['zh-CN']),
  }
  function LocaleProvider({
    locale,
    children,
  }: {
    locale: Locale
    children: ReactNode
  }) {
    return createElement(I18nextProvider, { i18n: catalogs[locale] }, children)
  }
  function useMessages() {
    const { t } = useTranslation()
    return (...[key, values]: Args<Message, Variables>) =>
      values === undefined
        ? t(key as string)
        : t(key as string, values as Record<string, unknown>)
  }
  // For dates and numbers, which are no messages.
  function useLocale(): Locale {
    const { i18n } = useTranslation()
    return i18n.language === 'zh-CN' ? 'zh-CN' : 'en'
  }
  return { LocaleProvider, useLocale, useMessages }
}
