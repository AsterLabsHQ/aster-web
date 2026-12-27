import {
  LocaleProvider,
  textsOf,
  useMessages,
  type Locale,
  type Message,
} from '@aster/i18n/stories'
import type { optionHues } from '@aster/ui/foundations'
import type { ReactNode } from 'react'

export type Hue = (typeof optionHues)[number]
const labels = new Map(
  Object.entries({
    gray: 'tagArchived',
    blue: 'tagInProgress',
    green: 'tagDone',
    orange: 'tagPlanned',
    purple: 'tagReview',
    teal: 'tagDraft',
    red: 'tagUrgent',
    yellow: 'tagBlocked',
    pink: 'tagFeedback',
    brown: 'tagPending',
  } satisfies Record<Hue, Message>),
)

export function hueLabel(hue: Hue) {
  const label = labels.get(hue)
  if (label === undefined) throw new Error('UNKNOWN_OPTION_HUE')
  return label
}

export function useCountFormat() {
  const t = useMessages()
  return (count: number, capped: boolean) =>
    capped ? t('badgeOverflow', { count }) : t('badgeCount', { count })
}

export function useRangeLabels() {
  const t = useMessages()
  return {
    selected: (rows: number, columns: number) =>
      t('gridRangeSelected', { rows, columns }),
    copied: (count: number) => t('gridCopied', { count }),
  }
}

export function usePasteLabels() {
  const t = useMessages()
  return { resolving: t('gridResolving'), cancel: t('gridCancel') }
}

export function StoryLocale({
  locale,
  children,
}: {
  locale: Locale
  children: ReactNode
}) {
  return (
    <LocaleProvider texts={textsOf(locale)}>
      <div lang={locale} className="grid">
        {children}
      </div>
    </LocaleProvider>
  )
}
