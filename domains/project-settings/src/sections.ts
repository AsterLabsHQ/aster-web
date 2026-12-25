import type { useMessages } from '@aster/i18n/project-settings'
import type { ComponentType } from 'react'
import { FieldsSection } from './fields/section'
import { laterSection } from './later-section'
import type { SectionProps } from './section-props'
import { TypesSection } from './types/section'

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
    Content: laterSection(
      async () => (await import('./workflows/section')).WorkflowsSection,
    ),
  },
  {
    id: 'roles',
    text: (t) => t('roles'),
    Content: laterSection(
      async () => (await import('./roles/section')).RolesSection,
    ),
  },
  {
    id: 'relations',
    text: (t) => t('relations'),
    Content: laterSection(
      async () => (await import('./relations/section')).RelationsSection,
    ),
  },
  {
    id: 'new-items',
    text: (t) => t('newItems'),
    Content: laterSection(
      async () => (await import('./new-items/section')).NewItemsSection,
    ),
  },
  {
    id: 'item-page',
    text: (t) => t('itemPage'),
    Content: laterSection(
      async () => (await import('./item-page/section')).ItemPageSection,
    ),
  },
  {
    id: 'step-forms',
    text: (t) => t('stepForms'),
    Content: laterSection(
      async () => (await import('./step-forms/section')).StepFormsSection,
    ),
  },
  {
    id: 'access',
    text: (t) => t('access'),
    Content: laterSection(
      async () => (await import('./access/section')).AccessSection,
    ),
  },
  {
    id: 'navigation',
    text: (t) => t('navigation'),
    Content: laterSection(
      async () => (await import('./navigation/section')).NavigationSection,
    ),
  },
  {
    id: 'versions',
    text: (t) => t('versions'),
    Content: laterSection(
      async () => (await import('./versions/section')).VersionsSection,
    ),
  },
]
