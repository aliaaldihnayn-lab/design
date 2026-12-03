import { WEB_APP_URL } from '#docs/web-app'

import { PREVIEW_RELEASE_URL } from '../download/preview'

export const LINKS = {
  app: WEB_APP_URL,
  /** The download page, in the visitor's locale. */
  downloadPage: '/download',
  /**
   * Every release file on GitHub, where the download page falls back: the preview release the
   * desktop-preview workflow publishes, since the repository has no stable release yet.
   */
  download: PREVIEW_RELEASE_URL,
  github: 'https://github.com/aliaaldihnayn-lab/design',
  docs: '/getting-started',
  roadmap: '/development/roadmap'
} as const
