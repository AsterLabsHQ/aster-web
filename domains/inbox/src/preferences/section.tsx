import { useMessages } from '@aster/i18n/inbox-preferences'
import { useOnScreen, type Answer } from '@aster/platform'
import {
  Block,
  Button,
  EmptyState,
  ErrorMessage,
  PlaceSkeleton,
  Spinner,
  Switch,
} from '@aster/ui'
import { Fragment, useState } from 'react'
import {
  usePreferences,
  type PreferenceChange,
  type PreferenceRefusal,
  type PreferencesApi,
} from '../data/preferences'
import { EmailFilter, ProjectFilter } from './filters'
import { groups, toggleKind } from './topics'

type Result = {
  readonly field: string
} & (
  | { readonly state: 'saving'; readonly change: PreferenceChange }
  | { readonly state: 'saved' | PreferenceRefusal }
)
const errors = {
  invalid: 'preferenceInvalid',
  forbidden: 'preferenceForbidden',
  conflict: 'preferenceConflict',
  failed: 'recordFailed',
} as const

function Feedback({ result }: { readonly result: Result }) {
  const t = useMessages()
  if (result.state === 'saving') return <output>{t('memberSaving')}</output>
  if (result.state === 'saved') return <output>{t('preferenceSaved')}</output>
  return <ErrorMessage>{t(errors[result.state])}</ErrorMessage>
}

type Project = { readonly id: string; readonly name: string }

export function NotificationPreferences({
  api,
  projects,
}: {
  readonly api: PreferencesApi
  readonly projects: Answer<readonly Project[]>
}) {
  const t = useMessages()
  const { answer, save } = usePreferences(api)
  const isOnScreen = useOnScreen()
  const [result, setResult] = useState<Result>()
  if (answer.state === 'loading')
    return <PlaceSkeleton label={t('placesLoading')} />
  if (answer.state === 'failed')
    return (
      <EmptyState
        level={2}
        icon="CircleAlert"
        title={t('placesFailed')}
        description={t('invitationFailedDetail')}
        action={{ label: t('drawerRetry'), onClick: answer.onRetry }}
      />
    )
  const base = answer.value
  const pending = result?.state === 'saving' ? result : undefined
  const busy = pending !== undefined
  // The query holds the last confirmed answer. A refusal discards just this edit.
  const muted = pending?.change.mutedKinds ?? base.mutedKinds
  const projectIds = pending?.change.mutedProjectIds ?? base.mutedProjectIds
  const email = { ...base.email, ...pending?.change.email }
  function change(field: string, patch: PreferenceChange) {
    if (busy) return
    setResult({ field, state: 'saving', change: patch })
    void save(base, patch).then((reason) => {
      if (isOnScreen()) setResult({ field, state: reason ?? 'saved' })
    })
  }
  return (
    <>
      {groups.map(({ title, topics, locked }) => (
        <Block
          key={title}
          title={t(title)}
          description={locked ? t('preferenceLocked') : undefined}
        >
          <div className="grid gap-3">
            {topics.map(([kind, label, detail]) => (
              <Fragment key={kind}>
                <div>
                  {locked ? (
                    <Switch
                      label={t(label)}
                      description={t(detail)}
                      checked
                      unavailable={t('preferenceLocked')}
                      onCheckedChange={() => undefined}
                    />
                  ) : (
                    <Switch
                      label={t(label)}
                      description={t(detail)}
                      checked={!muted.includes(kind)}
                      disabled={busy && pending.field !== kind}
                      pending={
                        pending?.field === kind ? t('memberSaving') : undefined
                      }
                      onCheckedChange={(checked) => {
                        change(kind, {
                          mutedKinds: toggleKind(muted, kind, checked),
                        })
                      }}
                    />
                  )}
                  {result?.field === kind && <Feedback result={result} />}
                </div>
              </Fragment>
            ))}
          </div>
        </Block>
      ))}
      <Block
        title={t('preferenceProjects')}
        description={t('preferenceProjectsDetail')}
      >
        {projects.state === 'loading' && <Spinner label={t('placesLoading')} />}
        {projects.state === 'failed' && (
          <div className="flex flex-wrap items-center gap-2">
            <ErrorMessage>{t('preferenceProjectsFailed')}</ErrorMessage>
            <Button variant="secondary" onClick={projects.onRetry}>
              {t('drawerRetry')}
            </Button>
          </div>
        )}
        {projects.state === 'ready' && (
          <ProjectFilter
            projects={projects.value}
            muted={projectIds}
            busy={busy}
            onChange={(patch) => {
              change('projects', patch)
            }}
          />
        )}
        {result?.field === 'projects' && <Feedback result={result} />}
      </Block>
      <Block
        title={t('preferenceEmail')}
        description={
          email.address === undefined
            ? t('preferenceNoAddress')
            : t('preferenceAddress', { address: email.address })
        }
      >
        <EmailFilter
          email={email}
          busy={busy}
          onChange={(patch) => {
            change('email', patch)
          }}
        />
        {result?.field === 'email' && <Feedback result={result} />}
      </Block>
    </>
  )
}
