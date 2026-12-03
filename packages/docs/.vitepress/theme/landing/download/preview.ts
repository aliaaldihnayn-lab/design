import type { Arch, FileFormat, Platform } from './releases'

/**
 * The preview release `.github/workflows/desktop-preview.yml` publishes on every push, and the
 * installers in it. The home page links each platform to its file here, and the download page
 * recognises the same files in the release it reads, so the two cannot name different files.
 */
export const PREVIEW_RELEASE_URL =
  'https://github.com/aliaaldihnayn-lab/design/releases/tag/desktop-preview'

const PREVIEW_DOWNLOADS =
  'https://github.com/aliaaldihnayn-lab/design/releases/download/desktop-preview'

export interface PreviewFile {
  /** Names the file in each language's copy. */
  id: 'mac-arm64' | 'mac-intel' | 'windows-x64' | 'android-arm64'
  platform: Platform
  arch: Arch
  format: FileFormat
  name: string
  url: string
}

/** In the order the home page lists them; the APK is built for arm64 (`mobile/build-apk.sh`). */
export const PREVIEW_FILES: readonly PreviewFile[] = (
  [
    {
      id: 'mac-arm64',
      platform: 'mac',
      arch: 'arm64',
      format: 'dmg',
      name: 'Lawha-macos-arm64.dmg'
    },
    { id: 'mac-intel', platform: 'mac', arch: 'x64', format: 'dmg', name: 'Lawha-macos-intel.dmg' },
    {
      id: 'windows-x64',
      platform: 'windows',
      arch: 'x64',
      format: 'exe',
      name: 'Lawha-windows-x64.exe'
    },
    {
      id: 'android-arm64',
      platform: 'android',
      arch: 'arm64',
      format: 'apk',
      name: 'Lawha-android.apk'
    }
  ] as const
).map((file) => ({ ...file, url: `${PREVIEW_DOWNLOADS}/${file.name}` }))
