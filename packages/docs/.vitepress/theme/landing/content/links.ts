export const LINKS = {
  app: 'https://app.lawha.invalid/demo',
  /** The download page, in the visitor's locale. */
  downloadPage: '/download',
  /**
   * Every release file on GitHub, where the download page falls back: the preview release the
   * desktop-preview workflow publishes, since the repository has no stable release yet.
   */
  download: 'https://github.com/aliaaldihnayn-lab/design/releases/tag/desktop-preview',
  github: 'https://github.com/aliaaldihnayn-lab/design',
  docs: '/getting-started',
  roadmap: '/development/roadmap'
} as const
