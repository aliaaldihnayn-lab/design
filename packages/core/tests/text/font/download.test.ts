import { describe, expect, test } from 'bun:test'
import { join } from 'node:path'

import { FIXTURES } from '#core-tests/helpers/paths'

import { documentFontStatus, FontManager, type DownloadedFontCache } from '@lawha/core/text'
import { SceneGraph } from '@lawha/scene-graph'

const FONT_URL = 'https://fonts.gstatic.com/s/test/matched.woff2'

/** Google Fonts as a provider serves it, with only `families` in its catalogue; no network. */
async function googleCatalog(families: string[]) {
  const woff2 = await Bun.file(join(FIXTURES, 'fonts', 'InterVariable-Faces.woff2')).arrayBuffer()
  const requested: string[] = []
  const fetcher = async (input: string) => {
    const url = new URL(input)
    if (url.href.startsWith('https://fonts.google.com/metadata/fonts'))
      return Response.json({
        familyMetadataList: families.map((family) => ({
          family,
          axes: [],
          fonts: { '400': {}, '600': {}, '700': {} }
        }))
      })
    if (url.href.startsWith('https://fonts.google.com/metadata/icons'))
      return new Response(`)]}'\n${JSON.stringify({ families: [] })}`)
    if (url.href.startsWith('https://fonts.googleapis.com/css2')) {
      const family = url.searchParams.get('family') ?? ''
      requested.push(family)
      const name = family.split(':')[0] ?? ''
      if (!families.includes(name)) return new Response('', { status: 400 })
      return new Response(
        `@font-face { font-family: '${name}'; font-style: normal; font-weight: 400; src: url(${FONT_URL}) format('woff2'); }`
      )
    }
    if (url.href === FONT_URL) return new Response(woff2.slice(0))
    return new Response(null, { status: 404 })
  }
  return { fetcher, requested }
}

/** A downloaded font cache in memory, as the desktop app keeps one on disk. */
function memoryCache(): DownloadedFontCache & { files: Map<string, ArrayBuffer> } {
  const files = new Map<string, ArrayBuffer>()
  return {
    files,
    async read(family, style) {
      return files.get(`${family}|${style}`) ?? null
    },
    async write(family, style, data) {
      files.set(`${family}|${style}`, data)
    }
  }
}

async function onlineManager(families: string[]) {
  const { fetcher, requested } = await googleCatalog(families)
  const manager = new FontManager()
  manager.setOnlineFontProviders({ google: true })
  manager.setWebFontFetch(fetcher)
  return { manager, requested }
}

function statusOf(manager: FontManager, family: string) {
  const graph = new SceneGraph()
  const pageId = graph.getPages()[0]?.id ?? graph.rootId
  graph.createNode('TEXT', pageId, { fontFamily: family, text: 'Hi' })
  return documentFontStatus(graph, pageId, manager).faces[0]
}

describe('missing fonts downloaded from a provider', () => {
  test('a PostScript name is downloaded as the family the catalogue lists, at its weight', async () => {
    const { manager, requested } = await onlineManager(['Open Sans', 'Arimo'])
    expect(await manager.loadFont('ABCDEF+OpenSans-SemiBold', 'Regular')).not.toBeNull()
    expect(requested.some((family) => family.startsWith('Open Sans:'))).toBe(true)
    expect(requested.some((family) => family.includes('600'))).toBe(true)
    expect(manager.fontResolution('ABCDEF+OpenSans-SemiBold', 'Regular')).toEqual({
      kind: 'downloaded',
      family: 'Open Sans',
      style: 'SemiBold',
      provider: 'google'
    })
    expect(statusOf(manager, 'ABCDEF+OpenSans-SemiBold')).toMatchObject({
      status: 'available',
      source: 'google'
    })
  })

  test('a commercial family no catalogue lists is drawn by its open twin, keeping its name', async () => {
    const { manager, requested } = await onlineManager(['Open Sans', 'Arimo'])
    expect(await manager.loadFont('Helvetica Neue LT Std', 'Regular')).not.toBeNull()
    expect(manager.isStyleLoaded('Helvetica Neue LT Std', 'Regular')).toBe(true)
    expect(requested.some((family) => family.startsWith('Arimo:'))).toBe(true)
    expect(manager.fontResolution('Helvetica Neue LT Std', 'Regular')).toEqual({
      kind: 'substituted',
      family: 'Arimo',
      reason: 'not-free'
    })
    expect(statusOf(manager, 'Helvetica Neue LT Std')).toMatchObject({
      family: 'Helvetica Neue LT Std',
      status: 'substituted',
      substituteFamily: 'Arimo'
    })
  })

  test('with online fonts off nothing is asked of a provider, and the bundled stand-in draws', async () => {
    const { fetcher, requested } = await googleCatalog(['Open Sans', 'Arimo'])
    const manager = new FontManager()
    manager.setWebFontFetch(fetcher)
    manager.setOnlineFontProviders({})
    expect(await manager.loadFont('HelveticaNeue-Bold', 'Regular')).not.toBeNull()
    expect(requested).toEqual([])
    expect(manager.fontResolution('HelveticaNeue-Bold', 'Regular')).toMatchObject({
      kind: 'substituted',
      family: 'Inter'
    })
  })

  test('a downloaded font is kept, so it draws later with no network', async () => {
    const cache = memoryCache()
    const { manager } = await onlineManager(['Tajawal'])
    manager.setDownloadedFontCache(cache)
    expect(await manager.loadFont('Tajawal-Bold', 'Regular')).not.toBeNull()
    expect([...cache.files.keys()]).toEqual(['Tajawal-Bold|Regular'])

    const offline = new FontManager()
    offline.setOnlineFontProviders({})
    offline.setDownloadedFontCache(cache)
    expect(await offline.loadFont('Tajawal-Bold', 'Regular')).not.toBeNull()
    expect(offline.loadedFontSource('Tajawal-Bold', 'Regular')).toBe('cache')
  })

  test('an unrelated family is never downloaded in its place', async () => {
    const { manager, requested } = await onlineManager(['Open Sans', 'Arimo'])
    expect(await manager.loadFont('Opun Mai', 'Regular')).toBeNull()
    expect(requested.filter((family) => !family.startsWith('Opun Mai'))).toEqual([])
  })
})
