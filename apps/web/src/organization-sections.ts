import { LayoutGrid, Calendar } from '@aster/ui/icons'
import { part } from './part'

// The first entry also owns the bare address.
export const organizationSections = [
  {
    id: 'applications',
    name: 'orgApplications',
    Icon: LayoutGrid,
    Part: part(
      async () =>
        (await import('./organization-applications')).OrganizationApplications,
    ),
  },
  {
    id: 'planning-teams',
    name: 'orgPlanningTeams',
    Icon: Calendar,
    Part: part(
      async () => (await import('./organization-teams')).OrganizationTeams,
    ),
  },
] as const
