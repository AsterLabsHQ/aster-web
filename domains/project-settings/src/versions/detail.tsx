import { useMessages } from '@aster/i18n/project-settings'
import { useAnswer } from '@aster/platform'
import {
  Button,
  Description,
  ErrorMessage,
  Field,
  FieldList,
  Inline,
  Spinner,
} from '@aster/ui'
import {
  versionReading,
  type ProjectSettingsApi,
  type Version,
  type VersionDetail,
} from '../api'
import { changeLook } from '../publish/texts'
import { upgradeText } from './upgrade'

function Changes({
  changes,
}: {
  readonly changes: VersionDetail['changes'] | undefined
}) {
  const t = useMessages()
  if (!changes) return <Description>{t('versionFirst')}</Description>
  if (changes.length === 0) return <Description>{t('versionSame')}</Description>
  return (
    <FieldList>
      {changes.map((change) => (
        <Field
          key={change.kind + ' ' + change.id}
          label={change.name}
          emptyText={t('versionSame')}
          multiline
        >
          {changeLook(t, change).text}
        </Field>
      ))}
    </FieldList>
  )
}

// What a version changed, and what became of the items that were to follow it.
export function VersionChanges({
  api,
  projectId,
  version,
}: {
  readonly api: ProjectSettingsApi
  readonly projectId: string
  readonly version: Version
}) {
  const t = useMessages()
  const answer = useAnswer({
    ...versionReading(api, projectId, version),
    select: (detail) => detail,
  })
  switch (answer.state) {
    case 'loading':
      return (
        <Inline className="items-center gap-2">
          <Spinner label={t('placesLoading')} />
        </Inline>
      )
    case 'failed':
      return (
        <Inline className="items-center gap-2">
          <ErrorMessage>{t('versionFailed')}</ErrorMessage>
          <Button size="sm" onClick={answer.onRetry}>
            {t('drawerRetry')}
          </Button>
        </Inline>
      )
    case 'ready': {
      const { changes, upgrade } = answer.value
      return (
        <div className="flex flex-col gap-2">
          <Changes changes={changes} />
          {upgrade && <Description>{upgradeText(t, upgrade)}</Description>}
          {upgrade && upgrade.staying > 0 && (
            <Description>
              {t('versionStaying', { count: upgrade.staying })}
            </Description>
          )}
        </div>
      )
    }
  }
}
