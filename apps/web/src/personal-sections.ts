import { part } from './part'

// The order of the links is the order here. The first entry owns the bare address.
export const personalSections = [
  {
    id: 'notifications',
    name: 'personalNotifications',
    Part: part(
      async () =>
        (await import('./personal-notifications')).PersonalNotifications,
    ),
  },
  {
    id: 'security',
    name: 'personalSecurity',
    Part: part(
      async () => (await import('./personal-security')).PersonalSecurity,
    ),
  },
  {
    id: 'appearance',
    name: 'personalAppearance',
    Part: part(
      async () => (await import('./personal-appearance')).PersonalAppearance,
    ),
  },
] as const
