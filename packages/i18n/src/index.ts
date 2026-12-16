import { createInstance } from 'i18next'
import { createElement, type ReactNode } from 'react'
import { I18nextProvider, useTranslation } from 'react-i18next'
import en from './en.json'
import zh from './zh-CN.json'

const resources = { en: { translation: en }, 'zh-CN': { translation: zh } }
type Locale = keyof typeof resources
export type Message = keyof typeof resources.en.translation

function messages(lng: Locale) {
  const instance = createInstance()
  void instance.init({
    lng,
    resources,
    initAsync: false,
    fallbackLng: false,
    interpolation: { escapeValue: false },
  })
  return instance
}

const catalogs = { en: messages('en'), 'zh-CN': messages('zh-CN') }
export function LocaleProvider({
  locale,
  children,
}: {
  locale: Locale
  children: ReactNode
}) {
  return createElement(I18nextProvider, { i18n: catalogs[locale] }, children)
}
export function useMessages() {
  const { t } = useTranslation()
  return (key: Message) => t(key)
}
