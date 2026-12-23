import { linked, parse, type Inline } from '@aster/markdown'

function shown(inline: Inline) {
  if (inline.kind === 'text') return inline.text
  if (inline.kind !== 'link') return undefined
  const [only, ...rest] = inline.children
  return only?.kind === 'text' && rest.length === 0 ? only.text : undefined
}

// Signs, and words of a script without spaces, may stand after the address.
// An input method hands over several of them at once.
const after = /^[\p{P}\p{S}]*[\p{sc=Han}\p{sc=Hira}\p{sc=Kana}\p{sc=Hang}]*$/u

// The bare address at the end of a text, as the feed would find it.
export function addressAtEnd(text: string) {
  const word = /\S*(?:https?:\/\/|www\.)\S*$/i.exec(text)?.[0]
  if (word === undefined) return undefined
  const [block] = parse(word)
  if (block?.kind !== 'paragraph') return undefined
  const parts = block.children.map(shown)
  // A sign of Markdown in the word would move the places.
  if (parts.join('') !== word) return undefined
  const index = block.children.findLastIndex(({ kind }) => kind === 'link')
  const link = block.children.at(index)
  if (index < 0 || link?.kind !== 'link') return undefined
  if (!after.test(parts.slice(index + 1).join(''))) return undefined
  const start =
    text.length - word.length + parts.slice(0, index).join('').length
  return {
    start,
    end: start + (parts.at(index) ?? '').length,
    href: link.href,
  }
}

// What a person means who types an address into the link field.
export function toAddress(typed: string) {
  const text = typed.trim()
  if (linked(text)) return text
  if (/^[^\s@/:]+@[^\s@/:]+\.[^\s@/:]+$/.test(text)) {
    const mail = `mailto:${text}`
    return linked(mail) ? mail : undefined
  }
  const page = `https://${text}`
  return /^[^\s/:@]+\.[^\s/:@]+(?::\d+)?(?:[/?#]|$)/.test(text) && linked(page)
    ? page
    : undefined
}
