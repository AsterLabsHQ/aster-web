import { useLocale } from '@aster/i18n'
import { useMessages } from '@aster/i18n/project-settings'
import { PartList } from '../part-list'
import type { SectionProps } from '../section-props'
import { WorkflowDialog } from './dialog'
import { dropWorkflow, typesWith } from './edit'
import { workflowIcon } from './kinds'

// The workflows of a project. Several types can use the same one.
export function WorkflowsSection({
  api: { newId },
  settings: { published, draft },
  save,
}: SectionProps) {
  const t = useMessages()
  const list = new Intl.ListFormat(useLocale(), { type: 'unit' })
  const { definition } = draft
  return (
    <PartList
      label={t('workflows')}
      filterLabel={t('workflowSearch')}
      addLabel={t('workflowNew')}
      emptyTitle={t('workflowsNone')}
      items={definition.workflows}
      published={published.definition.workflows}
      lookOf={({ id, statuses, nodeFlow }) => {
        const users = typesWith(definition, id).map(({ name }) => name)
        return {
          icon: workflowIcon,
          kind: nodeFlow
            ? t('workflowNodes')
            : t('workflowStatuses', { count: statuses.length }),
          detail:
            users.length === 0
              ? t('fieldUnused')
              : t('fieldUsedBy', { types: list.format(users) }),
        }
      }}
      removal={{
        drop: dropWorkflow,
        detail: t('workflowRemoveDetail'),
        refused: t('fieldStillUsed'),
      }}
      save={save}
      renderDialog={(dialog) => (
        <WorkflowDialog
          dialog={dialog}
          definition={definition}
          newId={newId}
          save={save}
        />
      )}
    />
  )
}
