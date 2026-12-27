import type { Plain } from '../../catalog'
import { createLaterMessages } from '../../later'
import type * as shared from '../shared'
import type en from './en.json'

export type Variables = {
  panoScopeInfo: { visibility: string; scope: string }
  panoCurrent: { name: string }
  panoDelete: { name: string }
  panoRemoveItem: { name: string }
  panoRemoveItems: { count: number }
  panoRemoveLimit: { count: number }
  panoGridChosen: { count: number }
  panoAccessHint: { name: string }
  panoRevoke: { name: string }
  panoGrantSummary: { name: string; role: string }
  panoOrganizationGroup: { name: string }
  panoSpaceGroup: { name: string }
  panoInactive: { name: string }
  panoRestoreNamed: { name: string }
  panoRestored: { name: string }
  panoDeletedOn: { date: string }
  panoHomeSummary: { space: string; visibility: string; scope: string }
  panoLatest: { name: string }
  panoProjectIn: { name: string; space: string }
  panoSourceName: { project: string; type: string }
  panoSourceMenu: { name: string }
  panoDropSource: { name: string }
  panoFilterFor: { name: string }
  panoConditionAt: { position: number }
  panoDropCondition: { position: number }
  panoColumnAt: { position: number }
  panoColumnMenu: { name: string }
  panoMapNamed: { name: string }
  panoMapsTo: { source: string; field: string }
  panoPresence: { name: string; comparison: string }
  panoPredicate: { name: string; comparison: string; value: string }

  panoGridValue: { name: string }
  panoGridChoice: { name: string }
  panoGridRemove: { name: string }
  panoGridOperator: { name: string }
  panoGridMore: { count: number }
  panoGridGroupName: { name: string }
  panoGridSelected: { rows: number; columns: number }
  panoGridCopy: { count: number }
  panoGridSelect: { name: string }
  panoGridResize: { name: string }
  panoGridMenu: { name: string }
}
export type Message = shared.Message | Plain<keyof typeof en, Variables>
export const useMessages = createLaterMessages<
  Message,
  shared.Variables & Variables
>('panoramas')
