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

type Group = Pick<Section, 'id' | 'text'> & {
  readonly sections: readonly [Section, ...Section[]]
}

// The parts of the settings, in their order, by what somebody comes for.
export const sectionGroups: readonly [Group, ...Group[]] = [
  {
    id: 'items',
    text: (t) => t('groupItems'),
    sections: [
      { id: 'types', text: (t) => t('types'), Content: TypesSection },
      { id: 'fields', text: (t) => t('fields'), Content: FieldsSection },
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
    ],
  },
  {
    id: 'steps',
    text: (t) => t('groupSteps'),
    sections: [
      {
        id: 'workflows',
        text: (t) => t('workflows'),
        Content: laterSection(
          async () => (await import('./workflows/section')).WorkflowsSection,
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
        id: 'termination-reasons',
        text: (t) => t('typeReasons'),
        Content: laterSection(
          async () =>
            (await import('./termination-reasons/section')).ReasonsSection,
        ),
      },
    ],
  },
  {
    id: 'pages',
    text: (t) => t('groupPages'),
    sections: [
      {
        id: 'new-items',
        text: (t) => t('newItems'),
        Content: laterSection(
          async () => (await import('./new-items/section')).NewItemsSection,
        ),
      },
      {
        id: 'defaults',
        text: (t) => t('defaults'),
        Content: laterSection(
          async () => (await import('./defaults/section')).DefaultsSection,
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
        id: 'navigation',
        text: (t) => t('navigation'),
        Content: laterSection(
          async () => (await import('./navigation/section')).NavigationSection,
        ),
      },
    ],
  },
  {
    id: 'project',
    text: (t) => t('groupProject'),
    sections: [
      {
        id: 'basics',
        text: (t) => t('basics'),
        Content: laterSection(
          async () => (await import('./basics/section')).BasicsSection,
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
        id: 'actions',
        text: (t) => t('actions'),
        Content: laterSection(
          async () => (await import('./actions/section')).ActionsSection,
        ),
      },
      {
        id: 'automation',
        text: (t) => t('automation'),
        Content: laterSection(
          async () => (await import('./automation/section')).AutomationSection,
        ),
      },
      {
        id: 'versions',
        text: (t) => t('versions'),
        Content: laterSection(
          async () => (await import('./versions/section')).VersionsSection,
        ),
      },
    ],
  },
]

// The first one shows without a name in the address, and for a name that no section has.
export const sectionAt = (id: string | undefined): Section =>
  sectionGroups
    .flatMap(({ sections }) => sections)
    .find((section) => section.id === id) ?? sectionGroups[0].sections[0]
