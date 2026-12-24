import { createInstance, type i18n } from 'i18next'
import { createElement, type ReactNode } from 'react'
import { I18nextProvider, useTranslation } from 'react-i18next'

export type Locale = 'en' | 'zh-CN'

// The texts of one language, ready to use.
export type Texts = { readonly locale: Locale; readonly instance: i18n }

// The keys that take no values. A count has one key for each of its forms.
export type Plain<Keys, Variables> = Exclude<
  Keys,
  keyof Variables | `${keyof Variables & string}_${'one' | 'other'}`
>
type Args<Message, Variables> =
  [Message] | { [K in keyof Variables]: [K, Variables[K]] }[keyof Variables]

export function createTexts(
  locale: Locale,
  translation: Readonly<Record<string, string>>,
): Texts {
  const instance = createInstance()
  void instance.init({
    lng: locale,
    resources: { [locale]: { translation } },
    initAsync: false,
    fallbackLng: false,
    interpolation: { escapeValue: false },
  })
  return { locale, instance }
}

export function LocaleProvider({
  texts,
  children,
}: {
  texts: Texts
  children: ReactNode
}) {
  return createElement(I18nextProvider, { i18n: texts.instance }, children)
}

// For dates and numbers, which are no messages.
export function useLocale(): Locale {
  const { i18n } = useTranslation()
  return i18n.language === 'zh-CN' ? 'zh-CN' : 'en'
}

export function createMessages<Message extends string, Variables>() {
  // Declared first: the compiler keeps the result only for a hook that it can name.
  // Without it, every text on the screen would be new on each render.
  function useMessages() {
    const { t } = useTranslation()
    return (...[key, values]: Args<Message, Variables>) =>
      values === undefined
        ? t(key as string)
        : t(key as string, values as Record<string, unknown>)
  }
  return useMessages
}
