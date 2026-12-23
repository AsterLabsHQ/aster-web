import type { MentionCandidate } from './types'

// How the text shows somebody. Without a candidate it shows the plain name.
export function shownPerson(person: MentionCandidate | undefined) {
  return person && { name: person.name, agent: person.kind === 'agent' }
}
