import type { ApplicationRefusal } from '@aster/organization/applications'

export function applicationRefusal(
  status: number,
  code: string,
): ApplicationRefusal {
  if (status === 403) {
    if (code === 'project_admin_required' || code === 'project_read_only')
      return 'projectAdmin'
    if (code === 'tenant_admin_required') return 'forbidden'
  }
  if (status === 404) {
    if (code === 'project_not_found') return 'projectGone'
    if (code === 'application_not_found') return 'missing'
    if (code === 'application_installation_not_found') return 'gone'
  }
  if (status === 409 && code === 'application_already_installed')
    return 'installed'
  if (status === 400) {
    switch (code) {
      case 'invalid_application_name':
        return 'name'
      case 'invalid_identifier':
        return 'identifier'
      case 'invalid_application_scopes':
        return 'scopes'
      case 'invalid_application_project_role':
      case 'invalid_automation_assignment_grant':
        return 'role'
    }
  }
  return 'failed'
}
