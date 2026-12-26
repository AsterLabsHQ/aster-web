import { defer } from '@aster/platform'

export const feedView = defer(
  async () => (await import('./feed-view')).FeedView,
)
