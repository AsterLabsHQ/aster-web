import type { useMessages } from '@aster/i18n/project-settings'
import type { ComponentType } from 'react'
import { FieldsSection } from './fields/section'
import { NavigationSection } from './navigation/section'
import type { SectionProps } from './section-props'
import { TypesSection } from './types/section'
import { WorkflowsSection } from './workflows/section'

type Section = {
  // It stands in the address.
  readonly id: string
  readonly text: (t: ReturnType<typeof useMessages>) => string
  readonly Content: ComponentType<SectionProps>
}

// The parts of the settings, in their order. The first one shows without a name in the
// address, and for a name that no section has.
export const sections: readonly [Section, ...Section[]] = [
  { id: 'types', text: (t) => t('types'), Content: TypesSection },
  { id: 'fields', text: (t) => t('fields'), Content: FieldsSection },
  {
    id: 'workflows',
    text: (t) => t('workflows'),
    Content: WorkflowsSection,
  },
  {
    id: 'navigation',
    text: (t) => t('navigation'),
    Content: NavigationSection,
  },
]
