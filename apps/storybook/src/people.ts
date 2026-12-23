function id(number: number) {
  return `00000000-0000-4000-8000-${String(number).padStart(12, '0')}`
}

export const people = [
  {
    id: id(1),
    name: 'gridPersonA',
    kind: 'member',
    team: 'composerTeamDesign',
  },
  { id: id(3), name: 'gridPersonC', kind: 'member', team: 'composerTeamWeb' },
  { id: id(4), name: 'gridPersonD', kind: 'member', team: 'composerTeamWeb' },
  {
    id: id(5),
    name: 'gridPersonE',
    kind: 'member',
    team: 'composerTeamDesign',
  },
  { id: id(2), name: 'gridAgent', kind: 'agent', team: 'composerTeamRelease' },
] as const
