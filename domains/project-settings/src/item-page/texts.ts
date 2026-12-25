import type { Message, useMessages } from '@aster/i18n/project-settings'
import type { PageLine } from './form'

type Heading = Exclude<PageLine['kind'], 'field'>

const kinds = {
  tab: 'pageTab',
  group: 'pageGroup',
} as const satisfies Record<Heading, Message>
export const headingText = (kind: Heading) => kinds[kind]

// Until it has a name, a person hears where it stands.
export function namelessHeading(
  t: ReturnType<typeof useMessages>,
  kind: Heading,
  number: number,
) {
  switch (kind) {
    case 'tab':
      return t('pageTabNumber', { number })
    case 'group':
      return t('pageGroupNumber', { number })
  }
}
