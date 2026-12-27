import { useLocale } from '@aster/i18n'
import { useMessages } from '@aster/i18n/panoramas'
import { useAnswer, useKept } from '@aster/platform'
import {
  ActionList,
  Button,
  Description,
  PageBody,
  PageHeader,
  useOpening,
  type ActionRow,
} from '@aster/ui'
import { useLayoutEffect } from 'react'
import {
  commands,
  formatProjects,
  projectNames,
  type Context,
  type Command,
} from './context'
import { ViewDialog } from './dialogs'
import { Loading } from './loading'
import { identity, listReading, viewReading } from './data/readings'

// Summaries withhold sources. The detail reveals only the reader's own projection.
function Projects({ id, context }: { id: string; context: Context }) {
  const t = useMessages()
  const locale = useLocale()
  const { projects, api } = context
  const reading = viewReading(api, id)
  const answer = useAnswer({ ...reading, select: identity })
  const kept = useKept(reading)
  if (
    answer.state === 'failed' ||
    (answer.state === 'ready' && answer.value === 'failed')
  )
    return (
      <Button
        onClick={() => {
          void kept.refresh()
        }}
      >
        {t('panoRetrySources')}
      </Button>
    )
  if (answer.state !== 'ready' || projects.state !== 'ready')
    return <Description>{t('placesLoading')}</Description>
  if (typeof answer.value === 'string')
    return <Description>{t('placeGone')}</Description>
  const names = projectNames(answer.value, projects.value)
  return names.length > 0 ? (
    <Description>{formatProjects(locale, names)}</Description>
  ) : null
}

export function ViewsPage({ context }: { readonly context: Context }) {
  const { api, onTitle, linkTo, spaces, projects } = context
  const t = useMessages()
  const title = t('panoTitle')
  useLayoutEffect(() => {
    onTitle(title)
  }, [title, onTitle])
  const { now, start } = useOpening<Command>()
  const list = useAnswer({ ...listReading(api), select: identity })
  function rows(): ActionRow[] {
    if (list.state !== 'ready' || spaces.state !== 'ready') return []
    return list.value.map((view) => {
      const home = spaces.value.find(({ id }) => id === view.spaceId)
      return {
        id: view.id,
        name: view.name,
        icon: commands.mark,
        to: linkTo(view.id),
        meta: home?.name,
        detail: t('panoScopeInfo', {
          scope: t(view.scope === 'fixed' ? 'panoFixed' : 'panoCondition'),
          visibility: t(
            view.visibility === 'shared' ? 'panoShared' : 'panoPrivate',
          ),
        }),
        panel: view.canEdit ? (
          <Projects context={context} id={view.id} />
        ) : undefined,
      }
    })
  }
  const waiting = [spaces, projects, list].find((one) => one.state !== 'ready')
  return (
    <>
      <PageHeader
        title={title}
        actions={
          <Button
            icon={commands.plus}
            variant={commands.create}
            disabled={waiting !== undefined}
            onClick={({ currentTarget }) => {
              start({ kind: commands.edit }, { current: currentTarget })
            }}
          >
            {t('panoNew')}
          </Button>
        }
      />
      {waiting ? (
        <Loading answer={waiting} />
      ) : (
        <PageBody>
          <ActionList label={title} rows={rows()} empty={t('panoEmpty')} />
        </PageBody>
      )}
      {now && (
        <ViewDialog
          key={now.number}
          context={context}
          dialog={now}
          current={undefined}
        />
      )}
    </>
  )
}
