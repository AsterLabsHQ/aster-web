import { FormColumn } from '@aster/ui'
import { Fragment } from 'react'
import { later } from './later'
import { part } from './part'

const hours = () => import('./organization-member-hours')
const invitations = () => import('./organization-invitations')

// Directory actions open the same editors without loading the settings page.
export const HoursDialog = later(async () => (await hours()).HoursDialog)
export const InvitationDialog = later(
  async () => (await invitations()).InvitationDialog,
)

// The first entry also owns the bare address.
export const organizationSections = [
  {
    id: 'applications',
    name: 'orgApplications',
    Layout: FormColumn,
    Part: part(
      async () =>
        (await import('./organization-applications')).OrganizationApplications,
    ),
  },
  {
    id: 'planning-teams',
    name: 'orgPlanningTeams',
    Layout: FormColumn,
    Part: part(
      async () => (await import('./organization-teams')).OrganizationTeams,
    ),
  },
  {
    id: 'work-calendar',
    name: 'orgWorkCalendar',
    Layout: Fragment,
    Part: part(
      async () =>
        (await import('./organization-work-calendar')).OrganizationWorkCalendar,
    ),
  },
  {
    id: 'member-hours',
    name: 'orgMemberHours',
    Layout: FormColumn,
    Part: part(async () => (await hours()).OrganizationMemberHours),
  },
  {
    id: 'invitations',
    name: 'orgInvitations',
    Layout: FormColumn,
    Part: part(async () => (await invitations()).OrganizationInvitations),
  },
] as const
