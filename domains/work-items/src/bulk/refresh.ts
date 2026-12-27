import { useRefreshAbout, useRefreshOf } from '@aster/platform'

export function useRefreshBatch(projectId: string) {
  const refresh = useRefreshOf()
  const about = useRefreshAbout()
  return (ids: readonly string[]) => {
    void refresh({ kind: 'window', name: ['records', projectId] })
    void refresh({ kind: 'window', name: ['project-archive', projectId] })
    void refresh({ kind: 'window', name: ['my-work'] })
    // A job reports counts only. One project invalidation also avoids walking the
    // cache for every row. Live changes protect the revision of an open editor.
    const [only] = ids
    void about(
      'detail',
      ids.length === 1 && only !== undefined ? [projectId, only] : [projectId],
      ['record'],
    )
  }
}
