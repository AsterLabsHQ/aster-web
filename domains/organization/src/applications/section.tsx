import { useMessages } from '@aster/i18n/applications'
import {
  ActionList,
  Button,
  Description,
  EmptyState,
  Inline,
  ItemHeading,
  Tag,
  useOpening,
  type ActionRow,
  type ButtonProps,
} from '@aster/ui'
import { useState } from 'react'
import type { Application, ApplicationsApi, Installation } from './data/api'
import { useApplications, type Actions } from './data/list'
import type { Listing } from './data/model'
import { Reading } from './feedback'
import { NewApplication } from './new-application'
import { GrantCount, Projects } from './projects'
import { useScopeSummary } from './scopes'
import { RotateSecret, Uninstall } from './security'

function ApplicationList({
  api,
  actions,
  list,
}: {
  readonly api: ApplicationsApi
  readonly actions: Actions
  readonly list: Listing
}) {
  const t = useMessages()
  const scopes = useScopeSummary()
  const [newButton] = useState<NonNullable<ButtonProps['triggerRef']>>({
    current: null,
  })
  const { start: register, now: registration } = useOpening<
    Application | undefined
  >()
  const { start: projects, now: access } = useOpening<Installation>()
  const { start: rotate, now: rotation } = useOpening<Installation>()
  const { start: uninstall, now: removal } = useOpening<Installation>()
  function row(app: Installation): ActionRow {
    const { id, name } = app
    return {
      id,
      name,
      detail: scopes(app.authorizedScopes),
      tag: (
        <>
          <Tag hue="green">{t('appActive')}</Tag>
          <GrantCount api={api} id={id} />
        </>
      ),
      actionLabel: t('shellProjects'),
      actionAriaLabel: t('appProjects', { name }),
      onAction: ({ currentTarget }) => {
        projects(app, { current: currentTarget })
      },
      menu: {
        label: t('appMore', { name }),
        items: [
          {
            label: t('appRotate'),
            onSelect: (button) => {
              rotate(app, button)
            },
          },
          {
            label: t('appUninstall'),
            tone: 'destructive',
            onSelect: (button) => {
              uninstall(app, button)
            },
          },
        ],
      },
    }
  }

  return (
    <>
      <Inline className="items-center justify-between gap-2">
        <ItemHeading>{t('appList')}</ItemHeading>
        <Button
          variant="primary"
          icon="Plus"
          triggerRef={newButton}
          onClick={() => {
            register(undefined, newButton)
          }}
        >
          {t('appNew')}
        </Button>
      </Inline>
      <Description>{t('appIntro')}</Description>
      <ActionList
        label={t('appList')}
        rows={list.active.map(row)}
        empty={
          <EmptyState
            icon="Box"
            title={t('appEmpty')}
            description={t('appEmptyHint')}
          />
        }
      />
      {list.waiting.length > 0 && (
        <ActionList
          label={t('appWaiting')}
          title={t('appWaiting')}
          rows={list.waiting.map((app) => ({
            id: app.id,
            name: app.name,
            detail: scopes(app.scopes),
            actionLabel: t('appContinue'),
            actionAriaLabel: t('appFinish', { name: app.name }),
            onAction: ({ currentTarget }) => {
              register(app, { current: currentTarget })
            },
          }))}
        />
      )}
      {list.revoked.length > 0 && (
        <ActionList
          label={t('appHistory')}
          title={t('appHistory')}
          rows={list.revoked.map(({ id, name, authorizedScopes }) => ({
            id,
            name,
            tag: <Tag hue="gray">{t('appRevoked')}</Tag>,
            meta: t('appProjectCount', { count: 0 }),
            detail: scopes(authorizedScopes),
          }))}
        />
      )}
      {registration && (
        <NewApplication
          key={registration.number}
          actions={actions}
          dialog={
            registration.value &&
            !list.waiting.some(({ id }) => id === registration.value?.id)
              ? { ...registration, returnFocus: newButton }
              : registration
          }
        />
      )}
      {access && <Projects key={access.number} api={api} dialog={access} />}
      {rotation && (
        <RotateSecret
          key={rotation.number}
          actions={actions}
          dialog={rotation}
        />
      )}
      {removal && (
        <Uninstall
          key={removal.number}
          actions={actions}
          dialog={
            list.active.some(({ id }) => id === removal.value.id)
              ? removal
              : { ...removal, returnFocus: newButton }
          }
        />
      )}
    </>
  )
}

export function Applications({ api }: { readonly api: ApplicationsApi }) {
  const { answer, actions } = useApplications(api)
  return (
    <Reading answer={answer}>
      {(list) => <ApplicationList list={list} api={api} actions={actions} />}
    </Reading>
  )
}
