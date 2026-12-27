import { useMessages } from '@aster/i18n/project-settings'
import { useAnswer, useKept, useRefresh } from '@aster/platform'
import {
  Block,
  EmptyState,
  ErrorMessage,
  PlaceSkeleton,
  Switch,
} from '@aster/ui'
import { useState } from 'react'
import { requestsReading, type Refusal } from '../api'
import { refusalText } from '../refusal-text'
import type { SectionProps } from '../section-props'

function useRequests({ api, projectId }: SectionProps) {
  const reading = requestsReading(api, projectId)
  const answer = useAnswer({ ...reading, select: (value) => value })
  const kept = useKept(reading)
  const refresh = useRefresh()
  const [saving, setSaving] = useState(false)
  const [refusal, setRefusal] = useState<Refusal>()
  async function save(accessRequestsEnabled: boolean) {
    if (answer.state !== 'ready' || saving) return
    setSaving(true)
    setRefusal(undefined)
    const result = await api.saveRequests(projectId, {
      name: answer.value.name,
      accessRequestsEnabled,
    })
    if (typeof result === 'string') {
      setRefusal(result)
      if (result === 'stale') await refresh()
    } else {
      kept.change(() => result)
      await refresh()
    }
    setSaving(false)
  }
  return { answer, saving, refusal, save }
}

export function RequestSection(props: SectionProps) {
  const t = useMessages()
  const { answer, saving, refusal, save } = useRequests(props)
  if (answer.state === 'loading')
    return <PlaceSkeleton label={t('placesLoading')} />
  if (answer.state === 'failed')
    return (
      <EmptyState
        level={2}
        icon="CircleAlert"
        title={t('placesFailed')}
        action={{ label: t('drawerRetry'), onClick: answer.onRetry }}
      />
    )
  return (
    <Block title={t('requestSettings')} description={t('requestReviewers')}>
      <Switch
        label={t('requestSwitch')}
        description={t('requestSwitchDetail')}
        checked={answer.value.accessRequestsEnabled}
        pending={saving ? t('memberSaving') : undefined}
        onCheckedChange={(enabled) => {
          void save(enabled)
        }}
      />
      {refusal && (
        <ErrorMessage>
          {refusal === 'stale'
            ? t('requestNameChanged')
            : refusalText(t, refusal)}
        </ErrorMessage>
      )}
    </Block>
  )
}
