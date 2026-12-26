import type { IconName } from '@aster/ui/icons'

// The first line that fits. A new kind of file is one more line.
const looks: readonly { readonly type: RegExp; readonly icon: IconName }[] = [
  { type: /^image\//, icon: 'Image' },
  { type: /^video\//, icon: 'Film' },
  { type: /csv|spreadsheet|excel/, icon: 'Table' },
  { type: /zip|compressed|x-(?:tar|gtar|rar|7z|bzip2)/, icon: 'Archive' },
  { type: /json|javascript|typescript|xml|x-(?:sh|python)|html/, icon: 'Code' },
]

export function fileIcon(contentType: string): IconName {
  // An Office document has `xml` in its name, but nobody reads it as code.
  const name = contentType.replace('openxmlformats', '')
  return looks.find(({ type }) => type.test(name))?.icon ?? 'FileText'
}
