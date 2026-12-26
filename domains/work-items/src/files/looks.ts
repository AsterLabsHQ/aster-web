import type { IconName } from '@aster/ui/icons'

// The first line that fits. A new kind of file is one more line.
const looks: readonly { readonly type: RegExp; readonly icon: IconName }[] = [
  { type: /^image\//, icon: 'Image' },
  { type: /^video\//, icon: 'Film' },
  { type: /csv|spreadsheet|excel/, icon: 'Table' },
  { type: /zip|compressed|x-(?:tar|gtar|rar|7z|bzip2)/, icon: 'Archive' },
  { type: /json|javascript|typescript|xml|x-(?:sh|python)|html/, icon: 'Code' },
]

// What the server lets the browser show, and how. It leaves out SVG and HTML, which can run code.
const views: readonly {
  readonly type: RegExp
  readonly view: 'image' | 'document'
}[] = [
  { type: /^image\/(?:png|jpeg|gif|webp|avif|bmp)$/, view: 'image' },
  { type: /^application\/pdf$/, view: 'document' },
]

export const viewOf = (contentType: string) =>
  views.find(({ type }) => type.test(contentType))?.view

export function fileIcon(contentType: string): IconName {
  // An Office document has `xml` in its name, but nobody reads it as code.
  const name = contentType.replace('openxmlformats', '')
  return looks.find(({ type }) => type.test(name))?.icon ?? 'FileText'
}
