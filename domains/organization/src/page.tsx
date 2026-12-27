import { useMessages, type Message } from '@aster/i18n/organization'
import {
  EmptyState,
  FormColumn,
  PageBody,
  PageSections,
  type NavTarget,
} from '@aster/ui'
import type { ReactNode } from 'react'

type OrganizationProps = {
  readonly title: string
  readonly tenantAdmin: boolean
  readonly sections: readonly { readonly id: string; readonly name: Message }[]
  readonly current: string
  readonly linkTo: (id: string) => NavTarget
  readonly children: ReactNode
}

export function OrganizationPage({
  title,
  tenantAdmin,
  sections,
  current,
  linkTo,
  children,
}: OrganizationProps) {
  const t = useMessages()
  if (!tenantAdmin)
    return (
      <EmptyState
        level={2}
        icon="Building2"
        title={t('orgAdminOnly')}
        description={t('orgAskAdmin')}
      />
    )
  return (
    <PageBody>
      <PageSections
        label={title}
        groups={[
          {
            id: title,
            title,
            sections: sections.map(({ id, name }) => ({
              id,
              text: t(name),
              to: { ...linkTo(id), current: current === id },
            })),
          },
        ]}
      >
        <FormColumn>{children}</FormColumn>
      </PageSections>
    </PageBody>
  )
}
