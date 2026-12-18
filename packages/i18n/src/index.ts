import { createInstance } from 'i18next'
import { createElement, type ReactNode } from 'react'
import { I18nextProvider, useTranslation } from 'react-i18next'
import en from './en.json'
import zh from './zh-CN.json'

const resources = { en: { translation: en }, 'zh-CN': { translation: zh } }
type Locale = keyof typeof resources
type Variables = {
  gridSelectRow: { title: string }
  gridResize: { header: string }
  gridColumnMenu: { header: string }
  gridRecord: { id: string }
  gridUnique: { title: string; record: string }
  gridOpened: { title: string }
  gridMore: { count: number }
  gridMoreLabel: { count: number }
  gridItems: { count: number }
  gridLate: { count: number }
  gridHours: { count: number }
  gridDate: { day: number }
  gridDates: { start: number; end: number }
  gridSprint: { number: number }
  foundationPanel: { section: string; theme: string; density: string }
  foundationRole: { role: string }
  foundationValue: { value: string; source: string }
  foundationUtility: { utility: string }
  foundationGlyph: { glyph: string }
  tagRemove: { label: string }
  avatarParticipants: { names: string }
  avatarOverflow: { count: number }
  avatarOverflowText: { count: number }
  tabCount: { count: number }
  badgeCount: { count: number }
  badgeOverflow: { count: number }
  badgeInboxCount: { count: number }
  badgeTasksCount: { count: number }
  metricFilterActive: { label: string }
  metricPercent: { value: number }
  metricNumber: { value: number }
  buttonLastAction: { action: string }
  menuSelected: { item: string }
}
export type Message = Exclude<
  keyof typeof resources.en.translation,
  keyof Variables | `${keyof Variables}_${'one' | 'other'}`
>
type MessageArgs =
  [Message] | { [K in keyof Variables]: [K, Variables[K]] }[keyof Variables]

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
  return (...[key, values]: MessageArgs) =>
    values === undefined ? t(key) : t(key, values)
}
