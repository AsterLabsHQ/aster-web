import type { ComposerLabels } from '@aster/editor'
import { useMessages } from '@aster/i18n/work-items'

export function useComposerLabels(correcting: boolean): ComposerLabels {
  const t = useMessages()
  return {
    text: correcting ? t('composerCorrection') : t('composerText'),
    placeholder: t('composerPlaceholder'),
    send: t('composerSend'),
    save: t('composerSave'),
    cancel: t('composerCancel'),
    loading: t('composerLoading'),
    failed: t('composerFailed'),
    retry: t('composerRetry'),
    formats: t('composerFormats'),
    format: {
      heading: t('composerHeading'),
      bold: t('composerBold'),
      italic: t('composerItalic'),
      strike: t('composerStrike'),
      code: t('composerCode'),
      link: t('composerLink'),
      bulletList: t('composerBulletList'),
      orderedList: t('composerOrderedList'),
      taskList: t('composerTaskList'),
      blockquote: t('composerQuote'),
      codeBlock: t('composerCodeBlock'),
    },
    linkApply: t('composerLinkApply'),
    linkInvalid: t('composerLinkInvalid'),
    people: t('composerPeople'),
    members: t('composerMembers'),
    agents: t('composerAgents'),
    nobody: t('composerNobody'),
    tooMany: t('composerTooMany'),
    emptyTask: t('composerEmptyTask'),
    bytesLeft: (count) => t('composerBytesLeft', { count }),
    bytesOver: (count) => t('composerBytesOver', { count }),
    agentNote: (names) =>
      t('composerAgentNote', { names: names.join(t('composerAnd')) }),
    markdown: {
      done: t('markdownDone'),
      open: t('markdownOpen'),
      code: t('markdownCode'),
      table: t('markdownTable'),
    },
  }
}
