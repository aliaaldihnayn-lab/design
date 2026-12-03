import { describe, expect, test } from 'bun:test'

import { fill } from '#docs-config/theme/landing/content/messages/fill'
import { formatSize } from '#docs-config/theme/landing/download/format'
import {
  classifyAsset,
  latestReleases,
  releaseDate,
  releaseVersion
} from '#docs-config/theme/landing/download/releases'
import { platformOf } from '#docs-config/theme/landing/download/visitor'

const AGENTS = {
  mac: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15',
  windows:
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36',
  linux:
    'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36',
  android:
    'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36',
  iphone:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1'
}

describe('the visitor platform', () => {
  test('browsers on a system Lawha ships for name it', () => {
    expect(platformOf(AGENTS.mac, 0)).toBe('mac')
    expect(platformOf(AGENTS.windows, 0)).toBe('windows')
    expect(platformOf(AGENTS.android, 5)).toBe('android')
  })

  test('systems without an installer get the full list', () => {
    expect(platformOf(AGENTS.linux, 0)).toBeNull()
    expect(platformOf(AGENTS.iphone, 5)).toBeNull()
    // An iPad asks for desktop sites with a Mac's user agent, but no Mac takes touches.
    expect(platformOf(AGENTS.mac, 5)).toBeNull()
  })
})

describe('download copy', () => {
  test('fill puts values in their placeholders and leaves unknown ones', () => {
    expect(fill('Download for {platform}', { platform: 'macOS' })).toBe('Download for macOS')
    expect(fill('{count} commands, {missing}', { count: 24 })).toBe('24 commands, {missing}')
  })

  test('sizes are megabytes in the visitor language', () => {
    expect(formatSize(8_450_000, 'en')).toBe('8.5 MB')
    expect(formatSize(98_400_000, 'en')).toBe('98 MB')
    expect(formatSize(8_450_000, 'de')).toBe('8,5 MB')
  })
})

describe('the releases a build shows', () => {
  const release = (version: string, published: string, prerelease = false) => ({
    tag_name: `v${version}`,
    published_at: published,
    prerelease
  })

  test('pick the latest stable release by when it was published, not listed', () => {
    const { stable } = latestReleases([
      release('0.15.0', '2026-09-01T00:00:00Z'),
      release('0.15.1', '2026-09-18T00:00:00Z')
    ])
    expect(stable?.tag_name).toBe('v0.15.1')
  })

  test('show a beta only when it came out after the stable release', () => {
    const newer = latestReleases([
      release('0.16.0-beta.1', '2026-10-01T00:00:00Z', true),
      release('0.16.0-beta.2', '2026-10-10T00:00:00Z', true),
      release('0.15.1', '2026-09-18T00:00:00Z')
    ])
    expect(newer.beta?.tag_name).toBe('v0.16.0-beta.2')
    const older = latestReleases([
      release('0.16.0-beta.2', '2026-10-10T00:00:00Z', true),
      release('0.16.0', '2026-10-12T00:00:00Z')
    ])
    expect(older.beta).toBeNull()
  })

  test('show a beta without any stable release', () => {
    const { stable, beta } = latestReleases([release('0.1.0-beta.1', '2026-01-01T00:00:00Z', true)])
    expect(stable).toBeNull()
    expect(beta?.tag_name).toBe('v0.1.0-beta.1')
  })
})

describe('the preview release', () => {
  const asset = (name: string) => ({ name, url: `https://example.invalid/${name}`, size: 1 })

  test('offers each installer the preview workflow names, and nothing else', () => {
    expect(classifyAsset(asset('Lawha-android.apk'))).toMatchObject({
      platform: 'android',
      arch: 'arm64',
      format: 'apk'
    })
    expect(classifyAsset(asset('Lawha-macos-arm64.dmg'))).toMatchObject({
      platform: 'mac',
      arch: 'arm64',
      format: 'dmg'
    })
    expect(classifyAsset(asset('Lawha-macos-intel.dmg'))).toMatchObject({
      platform: 'mac',
      arch: 'x64',
      format: 'dmg'
    })
    expect(classifyAsset(asset('Lawha-windows-x64.exe'))).toMatchObject({
      platform: 'windows',
      arch: 'x64',
      format: 'exe'
    })
    for (const name of [
      'update-windows-x86_64.setup.exe',
      'update-darwin-aarch64.app.tar.gz',
      'latest.json',
      'android.json'
    ])
      expect(classifyAsset(asset(name))).toBeNull()
  })

  test('takes its version from its title and its date from its newest file', () => {
    expect(releaseVersion({ tag_name: 'v0.16.0', name: 'Lawha 0.16.0' })).toBe('0.16.0')
    expect(releaseVersion({ tag_name: 'desktop-preview', name: 'Lawha 0.17.13 (preview)' })).toBe(
      '0.17.13'
    )
    expect(releaseVersion({ tag_name: 'desktop-preview', name: null })).toBe('desktop-preview')
    expect(
      releaseDate({
        published_at: '2026-11-05T08:52:04Z',
        assets: [{ updated_at: '2026-12-03T08:14:30Z' }, { updated_at: '2026-12-03T08:14:29Z' }]
      })
    ).toBe('2026-12-03T08:14:30Z')
  })
})
