import type { useMessages } from '@aster/i18n/space-settings'
import type {
  Group,
  MemberRefusal,
  ProjectRole,
  SpaceRole,
} from '../data/members'

type Translate = ReturnType<typeof useMessages>
export type Role = ProjectRole | SpaceRole

export function roleText(t: Translate, kind: Group<Role>['kind'], role: Role) {
  switch (role) {
    case 'admin':
      return {
        label: t('memberAdmin'),
        description: t(
          kind === 'space' ? 'memberAdminOfSpace' : 'memberAdminOfProject',
        ),
      }
    case 'editor':
      return { label: t('memberEditor'), description: t('memberEditorDetail') }
    case 'viewer':
      return { label: t('memberViewer'), description: t('memberViewerDetail') }
    case 'member':
      return { label: t('memberPlain'), description: t('memberPlainDetail') }
  }
}

export function refusalText(t: Translate, refusal: MemberRefusal) {
  switch (refusal) {
    case 'forbidden':
      return t('memberForbidden')
    case 'gone':
      return t('memberGone')
    case 'lastAdmin':
      return t('memberLastAdmin')
    case 'assigned':
      return t('memberAssigned')
    case 'failed':
      return t('recordFailed')
  }
}
