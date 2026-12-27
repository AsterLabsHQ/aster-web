import { currentDay, useMomentTexts } from '@aster/i18n'
import { useMessages } from '@aster/i18n/work-items'
import {
  ActionList,
  Button,
  EmptyState,
  PlaceSkeleton,
  Tag,
  TextLink,
  type FormDialogProps,
} from '@aster/ui'
import { useState } from 'react'
import type { RecordPlace } from '../record/api'
import {
  developmentKinds,
  type DevelopmentApi,
  type DevelopmentKind,
  type PullState,
} from './api'
import { AddDevelopmentDialog } from './dialog'
import { lookOfKind, lookOfState } from './texts'
import { useDevelopment } from './use-development'

function StateTag({ state }: { readonly state: PullState }) {
  const t = useMessages()
  const { name, hue } = lookOfState(state)
  return <Tag hue={hue}>{t(name)}</Tag>
}

// The branches, commits and pull requests of an item.
export function RecordDevelopment({
  api,
  place,
  readOnly,
}: {
  readonly api: DevelopmentApi
  readonly place: RecordPlace
  // This person may not change anything in the project.
  readonly readOnly: boolean
}) {
  const t = useMessages()
  const { answer, noteOf, add, remove } = useDevelopment(api, place)
  const [today] = useState(currentDay)
  const moment = useMomentTexts(today)
  // Each opening starts with a new form, also while the last one fades out.
  const [adding, setAdding] = useState<
    { readonly number: number } & Pick<FormDialogProps, 'open' | 'returnFocus'>
  >()
  // A group that lost its last link stays, so the focus and the undo have their place.
  const [shown, setShown] = useState<ReadonlySet<DevelopmentKind>>(new Set())
  if (answer.state === 'loading')
    return <PlaceSkeleton label={t('placesLoading')} />
  if (answer.state === 'failed')
    return (
      <EmptyState
        icon="CircleAlert"
        alert
        title={t('developmentFailed')}
        description={t('invitationFailedDetail')}
        action={{ label: t('drawerRetry'), onClick: answer.onRetry }}
      />
    )
  const links = answer.value
  const all = developmentKinds.map((kind) => ({
    kind,
    look: lookOfKind(kind),
    rows: links.filter((link) => link.kind === kind),
  }))
  const filled = all.filter(({ rows }) => rows.length > 0)
  if (filled.some(({ kind }) => !shown.has(kind)))
    setShown(new Set([...shown, ...filled.map(({ kind }) => kind)]))
  const groups = all.filter(({ kind }) => shown.has(kind))
  return (
    <div className="flex flex-col gap-4">
      {!readOnly && (
        <div className="flex">
          <Button
            icon="Plus"
            onClick={({ currentTarget }) => {
              setAdding({
                number: (adding?.number ?? 0) + 1,
                open: true,
                returnFocus: { current: currentTarget },
              })
            }}
          >
            {t('developmentAdd')}
          </Button>
        </div>
      )}
      {groups.length === 0 && (
        <EmptyState
          icon="GitBranch"
          title={t('developmentNone')}
          description={readOnly ? undefined : t('developmentNoneDetail')}
        />
      )}
      {groups.map(({ kind, look, rows }) => (
        <ActionList
          key={kind}
          title={t(look.group)}
          level={3}
          label={t(look.group)}
          empty={t('linksGroupEmpty')}
          rows={rows.map((link) => ({
            id: link.id,
            icon: look.icon,
            name: link.title,
            link: <TextLink href={link.url}>{link.title}</TextLink>,
            tag: link.state && <StateTag state={link.state} />,
            detail: t('developmentUpdated', {
              moment: moment(new Date(link.updatedAt)).text,
            }),
            ...(!readOnly && {
              actionLabel: t('linksRemove'),
              actionAriaLabel: t('linksRemoveOne', { title: link.title }),
              onAction: () => {
                remove(link)
              },
            }),
            ...noteOf(link.id),
          }))}
        />
      ))}
      {adding && (
        <AddDevelopmentDialog
          key={adding.number}
          open={adding.open}
          returnFocus={adding.returnFocus}
          onAdd={add}
          onClose={() => {
            setAdding({ ...adding, open: false })
          }}
          onClosed={() => {
            setAdding(undefined)
          }}
        />
      )}
    </div>
  )
}
