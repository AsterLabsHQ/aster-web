import { createInstance, type i18n, type TFunction } from 'i18next'
import { createContext, use, useContext, type ReactNode } from 'react'
import { I18nextProvider, useTranslation } from 'react-i18next'

export type Locale = 'en' | 'zh-CN'

// The texts of one language, ready to use.
export type Texts = {
  readonly locale: Locale
  readonly instance: i18n
  // Those of the parts that load when somebody goes there, until they are there. The texts
  // of the examples are complete from the start.
  readonly later?: () => Arrival | undefined
}
type Arrival = {
  readonly arriving: Promise<void>
  // Something on the screen needs them.
  readonly wait: () => void
}
const LaterContext = createContext<Texts['later']>(undefined)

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

export function addTexts(
  { locale, instance }: Texts,
  texts: Readonly<Record<string, string>>,
) {
  instance.addResourceBundle(locale, 'translation', texts)
}

export function LocaleProvider({
  texts,
  children,
}: {
  texts: Texts
  children: ReactNode
}) {
  return (
    <I18nextProvider i18n={texts.instance}>
      <LaterContext.Provider value={texts.later}>
        {children}
      </LaterContext.Provider>
    </I18nextProvider>
  )
}

// For dates and numbers, which are no messages.
export function useLocale(): Locale {
  const { i18n } = useTranslation()
  return i18n.language === 'zh-CN' ? 'zh-CN' : 'en'
}

const speak =
  <Message extends string, Variables>(t: TFunction) =>
  (...[key, values]: Args<Message, Variables>) =>
    values === undefined
      ? t(key as string)
      : t(key as string, values as Record<string, unknown>)

export function createMessages<Message extends string, Variables>() {
  // Declared first: the compiler keeps the result only for a hook that it can name.
  // Without it, every text on the screen would be new on each render.
  function useMessages() {
    const { t } = useTranslation()
    return speak<Message, Variables>(t)
  }
  return useMessages
}

// Starts to load more texts for this instance. Nobody waits for them until something needs
// one. The result says whether they are still on their way.
export function bringLater(
  texts: Texts,
  read: () => Promise<Readonly<Record<string, string>>>,
): NonNullable<Texts['later']> {
  let there = false
  let current: Arrival | undefined
  function start(): Arrival {
    let needed = false
    const arriving = read().then(
      (more) => {
        addTexts(texts, more)
        there = true
      },
      (error: unknown) => {
        // What needed them says so. If nothing did, the next one tries again.
        if (!needed) current = undefined
        throw error
      },
    )
    arriving.catch(() => undefined)
    return {
      arriving,
      wait: () => {
        needed = true
      },
    }
  }
  current = start()
  return () => (there ? undefined : (current ??= start()))
}

// For a part of the app that loads when somebody goes there. It waits for its texts like it
// does for its code, so whoever writes a page does not think of them.
export function createLaterMessages<Message extends string, Variables>() {
  function useMessages() {
    const { t } = useTranslation()
    const arrival = useContext(LaterContext)?.()
    if (arrival) {
      arrival.wait()
      use(arrival.arriving)
    }
    return speak<Message, Variables>(t)
  }
  return useMessages
}
