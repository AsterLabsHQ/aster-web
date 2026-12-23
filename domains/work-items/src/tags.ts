// What the server takes: so many words, of so many signs each.
const mostTags = 50
const longestTag = 64

export type TypedTag =
  | { readonly word: string }
  | { readonly problem: 'full' | 'tooLong' }
  | undefined

// What a person types as another word of a field. Upper and lower case are not the same.
export function typedTag(query: string, known: readonly string[]): TypedTag {
  const word = query.replace(/\p{Cc}+/gu, ' ').trim()
  if (known.length >= mostTags) return { problem: 'full' }
  if (Array.from(word).length > longestTag) return { problem: 'tooLong' }
  return word === '' || known.includes(word) ? undefined : { word }
}
