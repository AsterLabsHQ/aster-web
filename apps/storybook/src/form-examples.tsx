import { useMessages } from '@aster/i18n'
import { Scope, type Choice } from '@aster/ui'
import { FormFrame } from '@aster/ui/foundations'
import { useState, type ReactNode } from 'react'
import { expect, waitFor } from 'storybook/test'
import { StoryLocale } from './story-locale'

export type FormArgs = {
  locale: 'en' | 'zh-CN'
  theme: 'light' | 'dark'
  density: 'comfortable' | 'compact'
}

export const formArgs = {
  locale: 'en',
  theme: 'light',
  density: 'comfortable',
} as const

export function useLateAnswer<T>(initial: T) {
  const [{ sent, received }, setValues] = useState({
    sent: initial,
    received: initial,
  })
  function submit(next: T) {
    setValues((previous) => ({ sent: next, received: previous.sent }))
  }
  return { sent, received, submit }
}

export function FormExample({
  settings,
  width = 'control',
  children,
}: {
  settings: FormArgs
  width?: 'choices' | 'control' | 'details' | 'sheet' | 'reorder'
  children: ReactNode
}) {
  return (
    <StoryLocale key={settings.locale} locale={settings.locale}>
      <Scope theme={settings.theme} density={settings.density}>
        <FormFrame width={width}>{children}</FormFrame>
      </Scope>
    </StoryLocale>
  )
}

export function useFormChoices(longName = false) {
  const t = useMessages()
  const statuses = [
    { kind: 'option', id: 'active', label: t('gridInProgress'), hue: 'blue' },
    { kind: 'option', id: 'planned', label: t('gridPlanned'), hue: 'gray' },
    { kind: 'option', id: 'review', label: t('gridReview'), hue: 'purple' },
    {
      kind: 'option',
      id: 'blocked',
      label: t('gridBlocked'),
      hue: 'orange',
      disabled: true,
    },
    {
      kind: 'option',
      id: 'done',
      label: t('gridDone'),
      hue: 'green',
      variant: 'solid',
    },
  ] as const satisfies readonly Choice[]
  const people = [
    { kind: 'person', id: 'maya', label: t('gridPersonA') },
    { kind: 'person', id: 'leo', label: t('gridPersonB') },
    {
      kind: 'person',
      id: 'amelia',
      label: longName ? t('boardName') : t('gridPersonC'),
    },
    { kind: 'person', id: 'release', label: t('gridAgent'), agent: true },
  ] as const satisfies readonly Choice[]
  const options = statuses.map(({ id, label }) => ({
    value: id,
    label,
    disabled: id === 'blocked',
  }))
  const labels = {
    search: t('gridFilterOptions'),
    empty: t('gridNoMatches'),
    searching: t('gridSearching'),
    failed: t('gridSearchFailed'),
    clear: t('gridClearSelection'),
    overflowText: (count: number) => t('gridMore', { count }),
    overflowLabel: (count: number) => t('gridMoreLabel', { count }),
  }
  const directory = {
    ...labels,
    search: t('gridFilterPeople'),
    overflowLabel: (count: number) => t('avatarOverflow', { count }),
  }
  return { statuses, people, options, labels, directory }
}

// A popup keeps its focus guards until it has faded out, and the accessibility check would report them.
export async function popupGone(canvas: {
  queryByRole: (role: string) => unknown
}) {
  await waitFor(async () => {
    await expect(canvas.queryByRole('dialog')).toBeNull()
    await expect(canvas.queryByRole('listbox')).toBeNull()
  })
}
