import type { useMessages } from '@aster/i18n/project-settings'
import type { AskedProblem, Rule } from './asked'

type Translate = ReturnType<typeof useMessages>

// How people read a rule about the field `name`.
export function ruleWords(t: Translate, rule: Rule, name: string) {
  switch (rule) {
    case 'visibleWhen':
      return {
        choice: t('ruleShowChoice'),
        title: t('ruleShow'),
        fieldLabel: t('ruleShowField', { name }),
        answerLabel: t('ruleShowAnswer', { name }),
      }
    case 'readOnlyWhen':
      return {
        choice: t('ruleCloseChoice'),
        title: t('ruleClose'),
        fieldLabel: t('ruleCloseField', { name }),
        answerLabel: t('ruleCloseAnswer', { name }),
      }
  }
}

export function askedProblemText(
  t: Translate,
  kind: AskedProblem['kind'],
  name: string,
) {
  switch (kind) {
    case 'need':
      return t('conditionBroken', { name })
    case 'rule':
      return t('ruleBroken', { name })
    case 'circle':
      return t('ruleCircle', { name })
  }
}
