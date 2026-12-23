import type { EditorState } from '@tiptap/pm/state'

export type MentionQuery = {
  readonly from: number
  readonly to: number
  readonly text: string
}

type Person = {
  readonly id: string
  readonly name: string
  readonly kind: 'member' | 'agent'
}

const most = 8
const chinese = /[\p{scx=Han}\p{scx=Hira}\p{scx=Kana}\p{scx=Hang}]$/u
const letter = /[\p{L}\p{N}_]$/u
const address = /(?:https?:\/\/|www\.)[\x21-\x7E]*$/i
const typed = /@([^\s@\uFFFC](?:[^@\uFFFC\n]{0,39})?)?$/u

// The `@` and the name after it, when the text ends inside of them.
export function queryAt(text: string) {
  const match = typed.exec(text)
  if (!match) return undefined
  const before = text.slice(0, match.index)
  // `ops@example.com` and `https://example.com/@ops` are addresses.
  if (address.test(before)) return undefined
  if (letter.test(before) && !chinese.test(before)) return undefined
  return { start: match.index, text: match[1] ?? '' }
}

export function mentionQuery({ selection }: EditorState): MentionQuery | null {
  const { $from, empty } = selection
  const { parent, parentOffset, pos } = $from
  if (!empty || !parent.isTextblock || parent.type.spec.code === true)
    return null
  if ($from.marks().some(({ type }) => type.name === 'code')) return null
  // Every other node counts as one sign, so the places stay the same.
  const found = queryAt(parent.textBetween(0, parentOffset, '', '\uFFFC'))
  if (!found) return null
  return { from: pos - parentOffset + found.start, to: pos, text: found.text }
}

function rank(name: string, query: string) {
  const at = name.toLocaleLowerCase().indexOf(query.toLocaleLowerCase())
  if (at <= 0) return at
  return /[\s\p{P}]/u.test(name.charAt(at - 1)) ? 1 : 2
}

// The group with the best match comes first. Both groups get a place.
export function findPeople<T extends Person>(
  people: readonly T[],
  query: string,
) {
  const found = people
    .map((person) => ({ person, rank: rank(person.name, query) }))
    .filter((one) => one.rank >= 0)
    .toSorted((one, other) => one.rank - other.rank)
  const agents = found.filter(({ person }) => person.kind === 'agent')
  const members = found.filter(({ person }) => person.kind === 'member')
  const places = Math.max(most - members.length, Math.min(agents.length, 3))
  const groups = [
    {
      id: 'member' as const,
      list: members.slice(0, most - Math.min(places, agents.length)),
    },
    { id: 'agent' as const, list: agents.slice(0, places) },
  ].filter(({ list }) => list.length > 0)
  return groups
    .toSorted(
      (one, other) =>
        (one.list.at(0)?.rank ?? 0) - (other.list.at(0)?.rank ?? 0),
    )
    .map(({ id, list }) => ({ id, people: list.map(({ person }) => person) }))
}
