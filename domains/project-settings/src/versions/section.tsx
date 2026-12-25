import { useLocale } from '@aster/i18n'
import { useMessages } from '@aster/i18n/project-settings'
import { usePages } from '@aster/platform'
import {
  ActionList,
  ConfirmDialog,
  Description,
  EmptyState,
  LoadMore,
  MenuItem,
  PlaceSkeleton,
  useToast,
} from '@aster/ui'
import { useState } from 'react'
import { versionsReading, type Refusal, type Version } from '../api'
import { isChanged } from '../changes'
import { refusalText } from '../refusal-text'
import type { SectionProps } from '../section-props'
import { VersionChanges } from './detail'

// What the project used before. An earlier version can become the draft again.
export function VersionsSection({
  api,
  projectId,
  settings: { published, draft },
  restore,
}: SectionProps) {
  const t = useMessages()
  const locale = useLocale()
  const { show } = useToast()
  const { answer, more } = usePages(versionsReading(api, projectId))
  const [opened, setOpened] = useState<ReadonlySet<number>>(new Set())
  const [chosen, setChosen] = useState<{ version: Version; open: boolean }>()
  const [pending, setPending] = useState(false)
  const [refusal, setRefusal] = useState<Refusal>()
  const changed = isChanged(published.definition, draft.definition)
  const moment = new Intl.DateTimeFormat(locale, {
    dateStyle: 'medium',
    timeStyle: 'short',
  })
  async function bringBack(version: Version) {
    setPending(true)
    setRefusal(undefined)
    const result = await restore(version.revision)
    setPending(false)
    if (typeof result === 'string') {
      setRefusal(result)
      return
    }
    setChosen({ version, open: false })
    show({
      tone: 'success',
      title: t('versionRestored', { version: version.revision }),
      detail: t('fieldDraftHint'),
    })
  }
  function toggle(revision: number) {
    setOpened((now) => {
      const next = new Set(now)
      if (!next.delete(revision)) next.add(revision)
      return next
    })
  }
  function rowOf(version: Version) {
    const { revision, current, restoredFrom } = version
    const date = moment.format(new Date(version.publishedAt))
    const open = opened.has(revision)
    return {
      id: String(revision),
      name: t('versionName', { version: revision }),
      meta: current ? t('versionCurrent') : undefined,
      detail:
        restoredFrom === undefined
          ? t('versionPublished', { date })
          : t('versionPublishedFrom', { date, version: restoredFrom }),
      actionLabel: open ? t('versionHide') : t('versionShow'),
      actionAriaLabel: t('versionShowOf', { version: revision }),
      actionExpanded: open,
      onAction: () => {
        toggle(revision)
      },
      panel: open && (
        <VersionChanges api={api} projectId={projectId} version={version} />
      ),
      menu: current
        ? undefined
        : {
            label: t('versionMore', { version: revision }),
            items: (
              <MenuItem
                onSelect={() => {
                  setRefusal(undefined)
                  setChosen({ version, open: true })
                }}
              >
                {t('versionRestore')}
              </MenuItem>
            ),
          },
    }
  }
  switch (answer.state) {
    case 'loading':
      return <PlaceSkeleton label={t('placesLoading')} />
    case 'failed':
      return (
        <EmptyState
          level={2}
          icon="CircleAlert"
          title={t('versionsFailed')}
          description={t('invitationFailedDetail')}
          action={{ label: t('drawerRetry'), onClick: answer.onRetry }}
        />
      )
    case 'ready':
      return (
        <>
          <Description>{t('versionsDetail')}</Description>
          <ActionList
            label={t('versions')}
            rows={answer.value.flatMap(({ items }) => items.map(rowOf))}
            footer={
              <LoadMore
                more={more}
                labels={{
                  load: t('inboxMore'),
                  failed: t('inboxMoreFailed'),
                  all: t('inboxMoreAll'),
                }}
              />
            }
          />
          {chosen && (
            <ConfirmDialog
              tone={changed ? 'destructive' : 'primary'}
              open={chosen.open}
              onOpenChange={() => {
                setChosen({ ...chosen, open: false })
              }}
              title={t('versionRestoreTitle', {
                version: chosen.version.revision,
              })}
              description={
                changed ? t('versionRestoreLoses') : t('versionRestoreDetail')
              }
              confirmLabel={t('versionRestore')}
              cancelLabel={t('stepCancel')}
              pending={pending ? t('memberSaving') : undefined}
              error={refusal && refusalText(t, refusal)}
              onConfirm={() => {
                void bringBack(chosen.version)
              }}
              onClosed={() => {
                setChosen(undefined)
              }}
            />
          )}
        </>
      )
  }
}
