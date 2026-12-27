import type { Message, useMessages } from '@aster/i18n/work-items'
import type { TagProps } from '@aster/ui'
import type { IconName } from '@aster/ui/icons'
import type { DevelopmentKind, DevelopmentRefusal, PullState } from './api'

const kindLooks: Readonly<
  Record<
    DevelopmentKind,
    {
      readonly name: Message
      readonly group: Message
      readonly icon: IconName
    }
  >
> = {
  pull_request: {
    name: 'developmentPull',
    group: 'developmentPulls',
    icon: 'GitPullRequest',
  },
  branch: {
    name: 'developmentBranch',
    group: 'developmentBranches',
    icon: 'GitBranch',
  },
  commit: {
    name: 'developmentCommit',
    group: 'developmentCommits',
    icon: 'GitCommitHorizontal',
  },
}

const stateLooks: Readonly<
  Record<PullState, { readonly name: Message; readonly hue: TagProps['hue'] }>
> = {
  open: { name: 'developmentOpen', hue: 'green' },
  draft: { name: 'developmentDraft', hue: 'gray' },
  merged: { name: 'developmentMerged', hue: 'purple' },
  closed: { name: 'developmentClosed', hue: 'red' },
}

export const lookOfKind = (kind: DevelopmentKind) => kindLooks[kind]
export const lookOfState = (state: PullState) => stateLooks[state]

const refusals: Readonly<Record<DevelopmentRefusal, Message>> = {
  forbidden: 'linksForbidden',
  gone: 'linksGone',
  limit: 'developmentLimit',
  invalid: 'developmentRefused',
  failed: 'recordFailed',
}
export const developmentRefusal = (
  t: ReturnType<typeof useMessages>,
  refusal: DevelopmentRefusal,
) => t(refusals[refusal])
