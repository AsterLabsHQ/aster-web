import { part } from './part'

// The first entry also owns the bare address.
export const organizationSections = [
  {
    id: 'applications',
    name: 'orgApplications',
    Part: part(
      async () =>
        (await import('./organization-applications')).OrganizationApplications,
    ),
  },
  {
    id: 'planning-teams',
    name: 'orgPlanningTeams',
    Part: part(
      async () => (await import('./organization-teams')).OrganizationTeams,
    ),
  },
] as const
