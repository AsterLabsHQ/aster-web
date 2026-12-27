import { useMessages, type Message } from '@aster/i18n/space-settings'
import { ActionList, Description, EmptyState, FormSkeleton } from '@aster/ui'
import type { Answer } from '@aster/platform'
import type { Rule, Source } from './api'

const permissions = {
  type_read: 'usageRead',
  conditional_row_visibility: 'usageVisibility',
  field_read: 'usageReadField',
  field_write: 'usageWriteField',
  module_visibility: 'usageNavigation',
  create: 'usageCreate',
  update: 'usageEdit',
  batch_update: 'usageBatchEdit',
  export: 'usageExport',
  team_work_time: 'usageTime',
  team_workload: 'usageWorkload',
  transition: 'usageMove',
  archive: 'usageArchive',
  restore: 'usageRestore',
  delete: 'usageDelete',
  recover: 'usageRecover',
} as const satisfies Record<Rule['permission'], Message>
const states = {
  draft: 'usageDraft',
  published: 'usagePublished',
  current: 'usageCurrent',
} as const

export function Usage({
  answer,
}: {
  readonly answer: Answer<readonly Source[]>
}) {
  const t = useMessages()
  if (answer.state === 'loading')
    return <FormSkeleton single label={t('usageLoading')} />
  if (answer.state === 'failed')
    return (
      <EmptyState
        icon="CircleAlert"
        alert
        title={t('usageFailed')}
        action={{ label: t('drawerRetry'), onClick: answer.onRetry }}
      />
    )
  if (!answer.value.length) return <Description>{t('usageEmpty')}</Description>
  function rule({ typeName, targetKind, targetName, permission }: Rule) {
    const target =
      typeName !== undefined && targetKind !== 'work_item_type'
        ? t('usageTarget', { type: typeName, name: targetName })
        : targetName
    return t('usageRule', { target, permission: t(permissions[permission]) })
  }
  return (
    <ActionList
      label={t('usageTitle')}
      title={t('usageTitle')}
      level={3}
      rows={answer.value.map(
        ({ kind, id, state, revision, name, references }) => ({
          id: JSON.stringify([kind, id, state, revision]),
          name,
          meta: t(kind === 'project' ? 'usageProject' : 'usageTemplate', {
            state: t(states[state]),
          }),
          body: {
            text: references.map(rule).join('\n'),
            expandLabel: t('usageShow'),
            collapseLabel: t('usageLess'),
          },
        }),
      )}
    />
  )
}
