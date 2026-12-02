/* eslint-disable max-lines -- font loading and registration share FontManager lifecycle state */

import type { CanvasKit, TypefaceFontProvider } from 'canvaskit-wasm'
import { uniq } from 'es-toolkit'

import type { FontVariation, SceneGraph } from '@lawha/scene-graph'
import {
  faceLoadKey,
  namesWeight,
  normalizeFontFamily,
  parseFontStyle,
  standardStyleName,
  styleToWeight
} from '@lawha/scene-graph/font-style'

import { DEFAULT_FONT_FAMILY, IS_BROWSER } from '#core/constants'
import { fontFallbackEntry, type FontFallbackScript } from '#core/text/fallbacks'
import { BundledFonts, type BundledFontLocator } from '#core/text/font/bundled'
import { FamilyFaceCatalog, type HostFontFamily } from '#core/text/font/catalog'
import { fontFaceRenderFamily, type FamilyFace } from '#core/text/font/faces'
import { loadHarfBuzz } from '#core/text/font/harfbuzz'
import { LocalFonts } from '#core/text/font/local'
import { matchFontFamily, requestedFace } from '#core/text/font/match'
import { sameFontFile, SharedReads, withHarfBuzz } from '#core/text/font/reads'
import {
  UnsupportedFontFormatError,
  type DownloadedFontCache,
  type FontFamilyOption,
  type FontInfo,
  type FontLoadedSource,
  type FontResolution,
  type FontUnavailableReason,
  type HostFontLoader,
  type LocalFontAccessState
} from '#core/text/font/sources'
import { fontStandIn, standInFont } from '#core/text/font/stand-in'
import {
  fontAxes,
  hasNamedInstance,
  namedInstances,
  namedInstanceVariations,
  type FontAxis,
  type NamedInstance
} from '#core/text/font/variation'
import { sfntFont } from '#core/text/font/woff2'
import { collectGraphFontKeys } from '#core/text/requirements/collect'
import { normalizedCoverageText, WebFontResolver } from '#core/text/web-font/resolver'
import type { ResolvedWebFont, WebFontFetch, WebFontProviderId } from '#core/text/web-font/resolver'

export type { BundledFontLocator } from '#core/text/font/bundled'

export class FontManager {
  private loadedFamilies = new Map<string, ArrayBuffer>()
  private loadedFamilySources = new Map<string, FontLoadedSource>()
  private unavailableFaces = new Map<string, FontUnavailableReason>()
  /** How faces loaded under another name than their own came to be drawn, by `family|style`. */
  private faceResolutions = new Map<string, FontResolution>()
  private supplementalFamilyData = new Map<string, ArrayBuffer[]>()
  /** The name each file of a family loaded from several files is registered under. */
  private fileFamilies = new Map<ArrayBuffer, string>()
  /**
   * Families a style's file was replaced in, such as a web font fetched again for more characters.
   * The old file stays registered first under the family's name, and CanvasKit draws with the
   * first file it has for a style, so these draw from each file's own name.
   */
  private replacedFamilies = new Set<string>()
  /**
   * The files each style's own file replaced, by `family|style`. They stay its fallbacks under
   * names of their own, never beside the file that replaced them, where CanvasKit would pick
   * between the two by the weight each declares.
   */
  private replacedFileData = new Map<string, Set<ArrayBuffer>>()
  private remoteCoverage = new Map<string, Set<string>>()
  private instanceVariations = new WeakMap<ArrayBuffer, Map<string, FontVariation[] | null>>()
  private variations = new WeakMap<
    ArrayBuffer,
    { axes: FontAxis[]; instances: NamedInstance[] } | null
  >()
  private blockedNodeIds = new Set<string>()
  private fontProvider: TypefaceFontProvider | null = null
  private fontProviders = new Set<TypefaceFontProvider>()
  private providerCanvasKits = new WeakMap<TypefaceFontProvider, CanvasKit>()
  private registrationGeneration = 0
  private providerRegistrations = new WeakMap<TypefaceFontProvider, Map<string, Set<ArrayBuffer>>>()
  private downloadedFontCache: DownloadedFontCache | null = null
  private fallbackUserAgent: string | undefined
  private hostFontLoader: HostFontLoader | null = null
  private readonly hostFontRequests = new SharedReads()
  private webFonts = new WebFontResolver()
  private readonly faceListeners = new Set<(family: string, style: string) => void>()
  private readonly bundled = new BundledFonts()
  private readonly localFonts = new LocalFonts()
  private readonly faces = new FamilyFaceCatalog({
    localFonts: () => this.localFonts.list(),
    webFaces: (family) => this.webFonts.familyFaces(family),
    bundledStyles: (family) => this.bundled.styles(family)
  })
  private cjkFallbackFamilies: string[] = []
  private cjkFallbackPromise: Promise<string[]> | null = null
  private arabicFallbackFamilies: string[] = []
  private arabicFallbackPromise: Promise<string[]> | null = null

  attachProvider(canvasKit: CanvasKit, provider: TypefaceFontProvider): void {
    this.fontProviders.add(provider)
    this.providerCanvasKits.set(provider, canvasKit)
    this.fontProvider = provider
    this.providerRegistrations.set(provider, new Map())
    this.registrationGeneration++
    for (const [cacheKey, data] of this.loadedFamilies) {
      const separator = cacheKey.indexOf('|')
      const family = cacheKey.slice(0, separator)
      this.registerFontInProvider(provider, family, data)
      for (const supplemental of this.supplementalFamilyData.get(cacheKey) ?? []) {
        this.registerFontInProvider(provider, family, supplemental)
      }
    }
  }

  detachProvider(provider: TypefaceFontProvider): void {
    this.fontProviders.delete(provider)
    this.providerRegistrations.delete(provider)
    if (this.fontProvider === provider) {
      this.fontProvider = Array.from(this.fontProviders).at(-1) ?? null
    }
  }

  provider(): TypefaceFontProvider | null {
    return this.fontProvider
  }

  /** The latest attached provider made by `canvasKit`; another build's provider cannot shape with it. */
  providerFor(canvasKit: CanvasKit): TypefaceFontProvider | null {
    return (
      Array.from(this.fontProviders)
        .reverse()
        .find((provider) => this.providerCanvasKits.get(provider) === canvasKit) ?? null
    )
  }

  generation(): number {
    return this.registrationGeneration
  }

  blockNodesUntilFontsResolve(nodeIds: readonly string[]): void {
    for (const nodeId of nodeIds) this.blockedNodeIds.add(nodeId)
  }

  unblockNodes(nodeIds: readonly string[]): void {
    for (const nodeId of nodeIds) this.blockedNodeIds.delete(nodeId)
  }

  isNodeBlocked(nodeId: string): boolean {
    return this.blockedNodeIds.has(nodeId)
  }

  localAccessState(): LocalFontAccessState {
    return this.localFonts.accessState()
  }

  setDownloadedFontCache(cache: DownloadedFontCache | null): void {
    this.downloadedFontCache = cache
  }

  setFallbackUserAgent(userAgent: string | undefined): void {
    this.fallbackUserAgent = userAgent
  }

  setHostFontLoader(loader: HostFontLoader | null): void {
    this.hostFontLoader = loader
    this.hostFontRequests.clear()
  }

  /** Lets a host that bundles `@lawha/core/assets` itself say where each file ended up. */
  setBundledFontLocator(locate: BundledFontLocator | null): void {
    this.bundled.setLocator(locate)
  }

  setOnlineFontProviders(settings: Partial<Record<WebFontProviderId, boolean>>): void {
    this.webFonts.setEnabled(settings)
    this.faces.forget()
  }

  /** The system fonts a desktop host lists, by family, with the style names of their faces. */
  setHostFontCatalog(fonts: readonly HostFontFamily[]): void {
    this.faces.setHostCatalog(fonts)
  }

  /**
   * The faces a family has: its installed fonts', else a web provider's, else the bundled ones;
   * `null` when nothing says, so a caller offers every weight.
   */
  familyFaces(family: string): Promise<FamilyFace[] | null> {
    return this.faces.faces(family)
  }

  /** The faces `familyFaces` found for a family, once it has; `undefined` before. */
  loadedFamilyFaces(family: string): FamilyFace[] | null | undefined {
    return this.faces.foundFaces(family)
  }

  /** Whether a family has this face, or nothing found so far says it has not. */
  offersFace(family: string, weight: number, italic: boolean): boolean {
    return this.faces.offersFace(family, weight, italic)
  }

  /** Calls the listener whenever the faces found so far are forgotten. */
  onFamilyFacesReset(listener: () => void): () => void {
    return this.faces.onReset(listener)
  }

  /** The faces known for a family without asking a provider; see {@link FamilyFaceCatalog}. */
  familyFacesSync(family: string): FamilyFace[] | null {
    return this.faces.facesSync(family)
  }

  setWebFontFetch(fetcher: WebFontFetch | null): void {
    this.webFonts.setRemoteFetch(fetcher)
  }

  resetWebFontFailures(family?: string, style?: string): void {
    this.webFonts.resetFailures(family, style)
  }

  enabledOnlineFontProviders(): WebFontProviderId[] {
    return this.webFonts.enabledProviders()
  }

  loadCachedFont(family: string, style = 'Regular', characters = ''): Promise<ArrayBuffer | null> {
    return withHarfBuzz(this.restoreCachedFont(family, style, characters))
  }

  private async restoreCachedFont(
    family: string,
    style = 'Regular',
    characters = ''
  ): Promise<ArrayBuffer | null> {
    const cached = await this.readDownloadedFont(family, style, characters)
    if (!cached) return null
    const key = `${family}|${style}`
    const loadedCoverage = this.remoteCoverage.get(key) ?? new Set<string>()
    for (const character of normalizedCoverageText(characters)) loadedCoverage.add(character)
    this.remoteCoverage.set(key, loadedCoverage)
    return this.registerAndCache(family, style, cached, 'cache')
  }

  async requestLocalFontAccess(): Promise<FontInfo[]> {
    const fonts = await this.localFonts.requestAccess()
    this.faces.forget()
    return fonts
  }

  async listFamilies(): Promise<string[]> {
    const options = await this.listFamilyOptions()
    return options.map((option) => option.family)
  }

  async listFamilyOptions(): Promise<FontFamilyOption[]> {
    const fonts = this.localFonts.list() ?? (await this.requestLocalFontAccess())
    const webFontFamilies = await Promise.all(
      this.enabledOnlineFontProviders().map(async (provider) => ({
        provider,
        families: await this.webFonts.listFamilies(provider)
      }))
    )
    const byFamily = new Map<string, FontFamilyOption>()
    byFamily.set(DEFAULT_FONT_FAMILY, { family: DEFAULT_FONT_FAMILY, source: 'bundled' })
    for (const { provider, families } of webFontFamilies) {
      for (const family of families) {
        if (!byFamily.has(family)) byFamily.set(family, { family, source: provider })
      }
    }
    for (const font of fonts) byFamily.set(font.family, { family: font.family, source: 'local' })
    return [...byFamily.values()].sort((a, b) => a.family.localeCompare(b.family))
  }

  preloadWebFontFamilies(): void {
    this.webFonts.preloadFamilies()
  }

  /** Reads a bundled font; concurrent loads of one file share a request. */
  fetchBundledFont(url: string): Promise<ArrayBuffer | null> {
    return this.bundled.fetch(url)
  }

  loadLocalFont(family: string, style = 'Regular'): Promise<ArrayBuffer | null> {
    return withHarfBuzz(this.findLocalOrBundledFont(family, style))
  }

  private async findLocalOrBundledFont(
    family: string,
    style = 'Regular'
  ): Promise<ArrayBuffer | null> {
    const loaded = this.loadedFamilies.get(`${family}|${style}`)
    if (loaded) {
      this.registerFontInCanvasKit(family, loaded)
      return loaded
    }
    return (
      (await this.loadInstalledFont(family, style)) ?? (await this.loadBundledFont(family, style))
    )
  }

  /**
   * The face installed on this machine, from the host or the browser's local fonts: by its own
   * name, else the installed face another spelling of its family names ("Helvetica Neue LT" for
   * an installed "HelveticaNeueLT"), registered under the name the document gave.
   */
  private async loadInstalledFont(family: string, style: string): Promise<ArrayBuffer | null> {
    const hostBuffer = await this.loadHostFont(family, style)
    if (hostBuffer) return this.registerAndCache(family, style, hostBuffer, 'local')
    const localBuffer = await this.localFonts.read(family, style)
    if (localBuffer) return this.registerAndCache(family, style, localBuffer, 'local')
    return this.loadMatchedInstalledFont(family, style)
  }

  private async loadMatchedInstalledFont(
    family: string,
    style: string
  ): Promise<ArrayBuffer | null> {
    await this.localFonts.listIfGranted()
    const match = this.faces.matchInstalled(family, style)
    if (!match) return null
    const { face } = match
    const data =
      (await this.loadHostFont(face.family, face.style)) ??
      (await this.localFonts.read(face.family, face.style))
    if (!data) return null
    const wanted = requestedFace(family, style, parseFontStyle(style))
    const registered = this.registerAndCache(family, style, data, 'local')
    this.faceResolutions.set(`${family}|${style}`, {
      kind: 'installed',
      family: face.family,
      style: face.style,
      match: match.kind,
      sameFace: match.byFaceName || (face.weight === wanted.weight && face.italic === wanted.italic)
    })
    return registered
  }

  /** The installed families, from the host's catalogue and the browser's local fonts. */
  installedFamilies(): string[] {
    return this.faces.installedFamilies()
  }

  /** How a face came to be drawn when not by its own name; null when it was, or is not loaded. */
  fontResolution(family: string, style: string): FontResolution | null {
    return this.faceResolutions.get(`${family}|${style}`) ?? null
  }

  private async loadBundledFont(family: string, style: string): Promise<ArrayBuffer | null> {
    const bundledURL = this.bundled.file(family, style)
    if (!bundledURL) return null
    try {
      const buffer = await this.fetchBundledFont(bundledURL)
      return buffer ? this.registerAndCache(family, style, buffer, 'bundled') : null
    } catch (e) {
      console.warn(`Bundled font load failed for "${family}" ${style}:`, e)
      return null
    }
  }

  loadRemoteFont(
    family: string,
    style = 'Regular',
    characters = '',
    signal?: AbortSignal
  ): Promise<ArrayBuffer | null> {
    return withHarfBuzz(this.downloadFont(family, style, characters, signal))
  }

  private async downloadFont(
    family: string,
    style = 'Regular',
    characters = '',
    signal?: AbortSignal
  ): Promise<ArrayBuffer | null> {
    signal?.throwIfAborted()
    if (typeof fetch === 'undefined') return null
    const coverage = this.remoteCoverage.get(`${family}|${style}`)
    if (
      characters &&
      coverage &&
      Array.from(characters).every((character) => coverage.has(character))
    ) {
      return this.loadedData(family, style)
    }
    try {
      const requestedCharacters = normalizedCoverageText(
        `${coverage ? Array.from(coverage).join('') : ''}${characters}`
      )
      const { resolved, listed } = await this.fetchWebFont(
        family,
        style,
        requestedCharacters,
        signal
      )
      if (!resolved || resolved.buffers.length === 0) return null
      const primary = resolved.buffers[0]
      const fetchedStyle = listed?.style ?? style
      // Providers serve faces by weight; a named face comes only from a variable file that has it.
      if (!namesWeight(fetchedStyle) && !hasNamedInstance(primary, fetchedStyle)) return null
      return await this.registerDownloaded(family, style, resolved, listed, requestedCharacters)
    } catch (e) {
      if (signal?.aborted) throw e
      console.warn(`Web font fetch failed for "${family}" ${style}:`, e)
      return null
    }
  }

  /** Keeps and registers a downloaded face under the name asked for, with the characters it has. */
  private async registerDownloaded(
    family: string,
    style: string,
    resolved: ResolvedWebFont,
    listed: { family: string; style: string } | null,
    characters: string
  ): Promise<ArrayBuffer | null> {
    const primary = resolved.buffers.at(0)
    if (!primary) return null
    const shards = resolved.buffers.slice(1)
    await this.writeDownloadedFont(family, style, primary, characters)
    const registered = this.registerAndCache(family, style, primary, resolved.provider)
    if (listed) {
      this.faceResolutions.set(`${family}|${style}`, {
        kind: 'downloaded',
        family: listed.family,
        style: listed.style,
        provider: resolved.provider
      })
    }
    const loadedCoverage = this.remoteCoverage.get(`${family}|${style}`) ?? new Set<string>()
    for (const character of characters) loadedCoverage.add(character)
    this.remoteCoverage.set(`${family}|${style}`, loadedCoverage)
    for (const shard of shards) this.registerSupplemental(family, style, shard)
    return registered
  }

  /**
   * The files of a face from the enabled providers: by its own name, else the family a
   * provider's catalogue lists for another spelling of it ("OpenSans-SemiBold" is its "Open Sans"
   * at 600), which `listed` then names.
   */
  private async fetchWebFont(
    family: string,
    style: string,
    characters: string,
    signal?: AbortSignal
  ): Promise<{
    resolved: ResolvedWebFont | null
    listed: { family: string; style: string } | null
  }> {
    const normalized = normalizeFontFamily(family)
    const families = normalized === family ? [family] : [family, normalized]
    const resolved = await this.webFonts.fetchFont(families, style, characters, signal)
    if (resolved) return { resolved, listed: null }
    const listed = await this.listedWebFamily(family, style)
    if (!listed) return { resolved: null, listed: null }
    return {
      resolved: await this.webFonts.fetchFont([listed.family], listed.style, characters, signal),
      listed
    }
  }

  /**
   * The family an enabled provider's catalogue lists for another spelling of `family`, and the
   * style its name asks for; null when none lists it, or lists it by that very name.
   */
  private async listedWebFamily(
    family: string,
    style: string
  ): Promise<{ family: string; style: string } | null> {
    for (const provider of this.enabledOnlineFontProviders()) {
      const listed = matchFontFamily(family, await this.webFonts.listFamilies(provider), {
        fuzzy: false
      })
      if (!listed || listed.family === family) continue
      const face = requestedFace(family, style, parseFontStyle(style))
      return { family: listed.family, style: faceLoadKey(face.weight, face.italic) }
    }
    return null
  }

  loadFont(
    family: string,
    style = 'Regular',
    characters = '',
    signal?: AbortSignal
  ): Promise<ArrayBuffer | null> {
    return withHarfBuzz(this.findFont(family, style, characters, signal))
  }

  private async findFont(
    family: string,
    style = 'Regular',
    characters = '',
    signal?: AbortSignal
  ): Promise<ArrayBuffer | null> {
    signal?.throwIfAborted()
    const loaded = this.loadedData(family, style)
    // A stand-in gives way to the family's own face once it is installed or local access is granted.
    if (loaded && this.loadedFontSource(family, style) === 'stand-in') {
      const installed = await this.loadInstalledFont(family, style)
      if (installed) return installed
      this.registerFontInCanvasKit(family, loaded)
      return loaded
    }
    if (loaded) {
      this.registerFontInCanvasKit(family, loaded)
      return this.withRemoteCoverage(family, style, loaded, characters, signal)
    }
    // An installed face of the style comes first; otherwise a variable file the family already
    // loaded draws it.
    const installed = await this.loadInstalledFont(family, style)
    if (installed) return installed
    const shared = this.sharedVariableFace(family, style)
    if (shared) return this.withRemoteCoverage(family, style, shared, characters, signal)

    return (
      (await this.loadBundledFont(family, style)) ??
      (await this.loadCachedFont(family, style, characters)) ??
      (await this.loadRemoteFont(family, style, characters, signal)) ??
      (await this.loadStandIn(family, style))
    )
  }

  /** Loads the open font drawn in place of a family no free source has; null when it has none. */
  loadStandInFont(family: string, style = 'Regular'): Promise<ArrayBuffer | null> {
    return withHarfBuzz(this.loadStandIn(family, style))
  }

  /**
   * The open font that draws a family nobody may ship, made to the family's widths and line box,
   * under the family's own name, so text is laid out and drawn alike wherever it is read from.
   */
  private async loadStandIn(family: string, style: string): Promise<ArrayBuffer | null> {
    const standIn = fontStandIn(family)
    if (!standIn) return null
    const face = requestedFace(family, style, parseFontStyle(style))
    const twinStyle = standardStyleName(face.weight, face.italic)
    // Its open twin has the family's own widths and line box, so it is drawn as it is; an open
    // family of its design is drawn as it is too.
    for (const twinFamily of [standIn.metricCompatible, standIn.similar]) {
      if (!twinFamily) continue
      const twin = await this.loadRemoteFont(twinFamily, twinStyle).catch(() => null)
      if (twin) return this.registerStandIn(family, style, twin.slice(0), twinFamily)
    }
    try {
      const file = await this.fetchBundledFont(standIn.file)
      if (!file) return null
      const font = standIn.similar
        ? await sfntFont(file)
        : standInFont(await sfntFont(file), standIn)
      return font ? this.registerStandIn(family, style, font, standIn.family) : null
    } catch (e) {
      console.warn(`Stand-in font load failed for "${family}" ${style}:`, e)
      return null
    }
  }

  /** Registers an open font drawn in place of a family no free source has. */
  private registerStandIn(
    family: string,
    style: string,
    data: ArrayBuffer,
    drawnFamily: string
  ): ArrayBuffer | null {
    const registered = this.registerAndCache(family, style, data, 'stand-in')
    this.faceResolutions.set(`${family}|${style}`, {
      kind: 'substituted',
      family: drawnFamily,
      reason: 'not-free'
    })
    return registered
  }

  /**
   * `data`, or a web font fetched again with `characters` when it came from the web without them,
   * as a provider cuts a font down to the text it is asked for.
   */
  private async withRemoteCoverage(
    family: string,
    style: string,
    data: ArrayBuffer,
    characters: string,
    signal?: AbortSignal
  ): Promise<ArrayBuffer> {
    const remoteCoverage = this.remoteCoverage.get(`${family}|${style}`)
    const missingRemoteCoverage = Boolean(
      characters &&
      remoteCoverage &&
      Array.from(characters).some((character) => !remoteCoverage.has(character))
    )
    return missingRemoteCoverage
      ? ((await this.loadRemoteFont(family, style, characters, signal)) ?? data)
      : data
  }

  /**
   * A variable font the family loaded for another style in the same slant whose weight axis
   * reaches this style's weight, registered for this style too: one file draws every weight.
   */
  private sharedVariableFace(family: string, style: string): ArrayBuffer | null {
    const { weight, italic } = parseFontStyle(style)
    // A face named apart from its weight ("Condensed Bold") is drawn by a file that has it.
    const named = !namesWeight(style)
    for (const [key, data] of this.loadedFamilies) {
      if (!key.startsWith(`${family}|`)) continue
      if (parseFontStyle(key.slice(family.length + 1)).italic !== italic) continue
      if (named && !hasNamedInstance(data, style)) continue
      const wght = fontAxes(data)?.find((axis) => axis.tag === 'wght')
      if (!wght || (!named && (weight < wght.min || weight > wght.max))) continue
      const coverage = this.remoteCoverage.get(key)
      if (coverage) this.remoteCoverage.set(`${family}|${style}`, new Set(coverage))
      return this.registerAndCache(family, style, data, this.loadedFamilySources.get(key))
    }
    return null
  }

  async ensureNodeFont(family: string, weight: number): Promise<void> {
    await this.loadFont(family, faceLoadKey(weight))
  }

  /** Registers a font the caller already has, resolving once its outlines can be read. */
  async markLoaded(
    family: string,
    style: string,
    data: ArrayBuffer,
    source: FontLoadedSource = 'registered'
  ): Promise<void> {
    this.registerAndCache(family, style, data, source)
    await loadHarfBuzz()
  }

  loadedFontSource(family: string, style: string): FontLoadedSource | null {
    return this.loadedFamilySources.get(`${family}|${style}`) ?? null
  }

  /** Why the host could not load an installed face, when it reported a reason. */
  unavailableReason(family: string, style: string): FontUnavailableReason | null {
    return this.unavailableFaces.get(`${family}|${style}`) ?? null
  }

  isLoaded(family: string): boolean {
    return [...this.loadedFamilies.keys()].some((k) => k.startsWith(`${family}|`))
  }

  isStyleLoaded(family: string, style: string): boolean {
    return this.loadedFamilies.has(`${family}|${style}`)
  }

  remoteStyleNeedsCoverage(family: string, style: string, characters: readonly string[]): boolean {
    const coverage = this.remoteCoverage.get(`${family}|${style}`)
    return !!coverage && characters.some((character) => !coverage.has(character))
  }

  loadedData(family: string, style: string): ArrayBuffer | null {
    return this.loadedFamilies.get(`${family}|${style}`) ?? null
  }

  /**
   * The variation axes and named instances of a family's variable font, from a face it has loaded,
   * in the slant asked for where it has one: `null` when the faces it has loaded are static,
   * `undefined` when it has loaded none.
   */
  familyVariation(
    family: string,
    italic?: boolean
  ): { data: ArrayBuffer; axes: FontAxis[]; instances: NamedInstance[] } | null | undefined {
    let loaded = false
    let other: { data: ArrayBuffer; axes: FontAxis[]; instances: NamedInstance[] } | null = null
    for (const [key, data] of this.loadedFamilies) {
      if (!key.startsWith(`${family}|`)) continue
      loaded = true
      let variation = this.variations.get(data)
      if (variation === undefined) {
        const axes = fontAxes(data)
        variation = axes ? { axes, instances: namedInstances(data) } : null
        this.variations.set(data, variation)
      }
      if (!variation) continue
      const slant = parseFontStyle(key.slice(family.length + 1)).italic
      if (italic === undefined || slant === italic) return { data, ...variation }
      other ??= { data, ...variation }
    }
    return loaded ? other : undefined
  }

  /** Axis coordinates for `style` when the loaded face is a variable font, otherwise `null`. */
  namedInstanceVariations(family: string, style: string): FontVariation[] | null {
    const data = this.loadedData(family, style)
    if (!data) return null
    let byStyle = this.instanceVariations.get(data)
    if (!byStyle) {
      byStyle = new Map()
      this.instanceVariations.set(data, byStyle)
    }
    if (!byStyle.has(style)) byStyle.set(style, namedInstanceVariations(data, style))
    return byStyle.get(style) ?? null
  }

  /**
   * The family CanvasKit is asked for to draw `style` of `family`. A family loaded from one file
   * draws under its own name, with every coverage shard, as some CJK and Arabic faces need to
   * paint. Loaded from several files, such as a bundled static face beside a downloaded variable
   * one, CanvasKit would pick among them by the weight each file declares, which can tie; each
   * style then draws from the file loaded for it, registered with its shards under a name of the
   * file's own. So does a family a style's file was replaced in, whose old file CanvasKit would
   * keep drawing under the family's name. Only the style's coverage shards join its file under
   * that name: a file it replaced, such as a static face cached before a variable one was
   * fetched, could declare the weight asked for and be drawn instead of the file it is outlined
   * from, so it draws only as a fallback, from `renderShardFamilies`.
   */
  renderFamily(family: string, style: string): string {
    const data = this.loadedData(family, style)
    if (!data || (this.familyFileCount(family) < 2 && !this.replacedFamilies.has(family)))
      return family
    const name = this.fileFamily(family, data)
    const replaced = this.replacedFileData.get(`${family}|${style}`)
    for (const shard of this.supplementalFamilyData.get(`${family}|${style}`) ?? [])
      if (!replaced?.has(shard)) this.registerFontInCanvasKit(name, shard)
    return name
  }

  /**
   * The names CanvasKit draws the other files of `style` of `family` under, such as the coverage
   * shards of a web font split by unicode-range. CanvasKit draws a character only from the first
   * file registered under a name, so each shard is a family of its own that text falls back to.
   */
  renderShardFamilies(family: string, style: string): string[] {
    return (this.supplementalFamilyData.get(`${family}|${style}`) ?? []).map((data) =>
      this.fileFamily(family, data)
    )
  }

  /** The files of `style` of `family` after its own, such as the shards of a split web font. */
  shardData(family: string, style: string): readonly ArrayBuffer[] {
    return this.supplementalFamilyData.get(`${family}|${style}`) ?? []
  }

  /** The name one file of `family` is registered under on its own. */
  private fileFamily(family: string, data: ArrayBuffer): string {
    let name = this.fileFamilies.get(data)
    if (!name) {
      name = fontFaceRenderFamily(family, `file ${this.fileFamilies.size + 1}`)
      this.fileFamilies.set(data, name)
    }
    this.registerFontInCanvasKit(name, data)
    return name
  }

  /** How many files the family's loaded styles come from. */
  private familyFileCount(family: string): number {
    const files = new Set<ArrayBuffer>()
    for (const [key, data] of this.loadedFamilies) if (key.startsWith(`${family}|`)) files.add(data)
    return files.size
  }

  collectFontKeys(graph: SceneGraph, nodeIds: string[]): Array<[string, string]> {
    return collectGraphFontKeys(graph, nodeIds)
  }

  async ensureCJKFallback(): Promise<string[]> {
    if (this.cjkFallbackFamilies.length > 0) return this.cjkFallbackFamilies
    if (this.cjkFallbackPromise) return this.cjkFallbackPromise

    this.cjkFallbackPromise = this.ensureFallbackFamilies('cjk', this.cjkFallbackFamilies)
    return this.cjkFallbackPromise
  }

  getCJKFallbackFamilies(): string[] {
    return this.cjkFallbackFamilies
  }

  setCJKFallbackFamily(family: string): void {
    if (!this.cjkFallbackFamilies.includes(family)) {
      this.cjkFallbackFamilies.push(family)
    }
  }

  async ensureArabicFallback(): Promise<string[]> {
    if (this.arabicFallbackFamilies.length > 0) return this.arabicFallbackFamilies
    if (this.arabicFallbackPromise) return this.arabicFallbackPromise

    this.arabicFallbackPromise = this.ensureFallbackFamilies('arabic', this.arabicFallbackFamilies)
    return this.arabicFallbackPromise
  }

  ensureFallbackPack(
    scripts: FontFallbackScript[] = ['cjk', 'arabic'],
    characters = '',
    signal?: AbortSignal
  ): Promise<Partial<Record<FontFallbackScript, string[]>>> {
    return withHarfBuzz(this.loadFallbackPack(scripts, characters, signal))
  }

  private async loadFallbackPack(
    scripts: FontFallbackScript[] = ['cjk', 'arabic'],
    characters = '',
    signal?: AbortSignal
  ): Promise<Partial<Record<FontFallbackScript, string[]>>> {
    signal?.throwIfAborted()
    const result: Partial<Record<FontFallbackScript, string[]>> = {}
    await Promise.all(
      scripts.map(async (script) => {
        signal?.throwIfAborted()
        const target = script === 'arabic' ? this.arabicFallbackFamilies : this.cjkFallbackFamilies
        if (signal) {
          result[script] = await this.ensureFallbackFamilies(script, target, characters, signal)
        } else if (script === 'arabic' && !characters) {
          result[script] = await this.ensureArabicFallback()
        } else if (script === 'cjk' && !characters) {
          result[script] = await this.ensureCJKFallback()
        } else {
          result[script] = await this.ensureFallbackFamilies(script, target, characters)
        }
      })
    )
    signal?.throwIfAborted()
    return result
  }

  getArabicFallbackFamilies(): string[] {
    return this.arabicFallbackFamilies
  }

  setArabicFallbackFamily(family: string): void {
    if (!this.arabicFallbackFamilies.includes(family)) {
      this.arabicFallbackFamilies.push(family)
    }
  }

  private async ensureFallbackFamilies(
    script: FontFallbackScript,
    targetFamilies: string[],
    characters = '',
    signal?: AbortSignal
  ): Promise<string[]> {
    signal?.throwIfAborted()
    const manifest = fontFallbackEntry(script, this.fallbackUserAgent)

    for (const family of manifest.localFamilies) {
      signal?.throwIfAborted()
      const loaded = await this.loadLocalFallback(family, signal)
      if (loaded && !targetFamilies.includes(family)) targetFamilies.push(family)
    }

    // With nothing installed, a fallback Lawha bundles draws the script before, and offline
    // instead of, any download.
    if (targetFamilies.length === 0) {
      await this.addBundledFallbacks(
        uniq([...manifest.localFamilies, ...manifest.remoteFamilies]),
        targetFamilies,
        signal
      )
    }

    if (targetFamilies.length === 0 || characters) {
      const results = await Promise.allSettled(
        manifest.remoteFamilies.map(async (family) => {
          signal?.throwIfAborted()
          const data = await this.loadRemoteFont(family, 'Regular', characters, signal)
          signal?.throwIfAborted()
          return data ? family : null
        })
      )
      for (const result of results) {
        if (
          result.status === 'fulfilled' &&
          result.value &&
          !targetFamilies.includes(result.value)
        ) {
          targetFamilies.push(result.value)
        }
      }
    }

    return targetFamilies
  }

  /**
   * Registers a fallback family installed on this machine; true when it loaded. A cancelled
   * preparation registers nothing it read late.
   */
  private async loadLocalFallback(family: string, signal?: AbortSignal): Promise<boolean> {
    const buffer =
      (await this.loadHostFont(family, 'Regular')) ?? (await this.localFonts.read(family))
    signal?.throwIfAborted()
    return buffer !== null && this.registerAndCache(family, 'Regular', buffer, 'fallback') !== null
  }

  /**
   * Where no installed font covers a script, a fallback Lawha ships (Noto Naskh Arabic) draws its
   * letters, offline too, instead of missing-glyph boxes. A cancelled preparation registers
   * nothing it read late.
   */
  private async addBundledFallbacks(
    families: string[],
    targetFamilies: string[],
    signal?: AbortSignal
  ): Promise<void> {
    for (const family of families) {
      signal?.throwIfAborted()
      const file = this.bundled.file(family, 'Regular')
      if (!file) continue
      const data = await this.fetchBundledFont(file).catch((error: unknown) => {
        console.warn(`Bundled font load failed for "${family}":`, error)
        return null
      })
      signal?.throwIfAborted()
      if (!data || !this.registerAndCache(family, 'Regular', data, 'bundled')) continue
      if (!targetFamilies.includes(family)) targetFamilies.push(family)
    }
  }

  private loadHostFont(family: string, style: string): Promise<ArrayBuffer | null> {
    const loader = this.hostFontLoader
    if (!loader) return Promise.resolve(null)
    return this.hostFontRequests.read(`${family}|${style}`, () =>
      this.readHostFont(loader, family, style)
    )
  }

  private async readHostFont(
    loader: HostFontLoader,
    family: string,
    style: string
  ): Promise<ArrayBuffer | null> {
    const key = `${family}|${style}`
    try {
      const data = await loader(family, style)
      // A read that started under a loader the host has replaced must not register its bytes.
      if (this.hostFontLoader !== loader) return null
      if (data) this.unavailableFaces.delete(key)
      return data
    } catch (e) {
      // A failure from a replaced loader says nothing about the face the new loader serves.
      if (this.hostFontLoader !== loader) return null
      if (e instanceof UnsupportedFontFormatError) {
        this.unavailableFaces.set(key, e.reason)
        return null
      }
      console.warn(`Host fallback font load failed for "${family}" ${style}:`, e)
      return null
    }
  }

  private async readDownloadedFont(
    family: string,
    style: string,
    characters = ''
  ): Promise<ArrayBuffer | null> {
    if (!this.downloadedFontCache) return null
    try {
      return await this.downloadedFontCache.read(family, style, characters)
    } catch (e) {
      console.warn(`Downloaded font cache read failed for "${family}" ${style}:`, e)
      return null
    }
  }

  private async writeDownloadedFont(
    family: string,
    style: string,
    data: ArrayBuffer,
    characters = ''
  ): Promise<void> {
    if (!this.downloadedFontCache) return
    try {
      await this.downloadedFontCache.write(family, style, data, characters)
    } catch (e) {
      console.warn(`Downloaded font cache write failed for "${family}" ${style}:`, e)
    }
  }

  /** Adds `buffer` to the files of `style` after its own, returning the copy of it they keep. */
  private registerSupplemental(family: string, style: string, buffer: ArrayBuffer): ArrayBuffer {
    const key = `${family}|${style}`
    const supplemental = this.supplementalFamilyData.get(key) ?? []
    const kept = supplemental.find((file) => sameFontFile(file, buffer))
    if (kept) return kept
    supplemental.push(buffer)
    this.supplementalFamilyData.set(key, supplemental)
    this.registerFontInCanvasKit(family, buffer)
    this.registerFontInBrowser(family, style, buffer)
    return buffer
  }

  private registerAndCache(
    family: string,
    style: string,
    buffer: ArrayBuffer,
    source?: FontLoadedSource
  ): ArrayBuffer | null {
    const key = `${family}|${style}`
    // Whatever drew the face before, it is drawn now by the file registered here.
    this.faceResolutions.delete(key)
    const existing = this.loadedFamilies.get(key)
    if (existing && sameFontFile(existing, buffer)) {
      if (source) this.loadedFamilySources.set(key, source)
      this.registerFontInCanvasKit(family, existing)
      return existing
    }
    if (existing) {
      const replaced = this.replacedFileData.get(key) ?? new Set<ArrayBuffer>()
      replaced.add(this.registerSupplemental(family, style, existing))
      this.replacedFileData.set(key, replaced)
      this.replacedFamilies.add(family)
    }
    this.loadedFamilies.set(key, buffer)
    if (source) this.loadedFamilySources.set(key, source)
    this.registerFontInCanvasKit(family, buffer)
    this.registerFontInBrowser(family, style, buffer)
    for (const listener of this.faceListeners) listener(family, style)
    return buffer
  }

  /**
   * Calls the listener with each face once its file is registered, by whatever path it loaded:
   * a paste, a script, a retry, or the renderer.
   */
  onFaceLoaded(listener: (family: string, style: string) => void): () => void {
    this.faceListeners.add(listener)
    return () => this.faceListeners.delete(listener)
  }

  private registerFontInCanvasKit(family: string, data: ArrayBuffer): boolean {
    let registered = false
    for (const provider of this.fontProviders) {
      registered = this.registerFontInProvider(provider, family, data) || registered
    }
    return registered
  }

  private registerFontInProvider(
    provider: TypefaceFontProvider,
    family: string,
    data: ArrayBuffer
  ): boolean {
    if (data.byteLength < 4) return false
    const registrations = this.providerRegistrations.get(provider) ?? new Map()
    const registeredData = registrations.get(family)
    if (registeredData?.has(data)) return true
    try {
      provider.registerFont(data, family)
      const familyRegistrations = registeredData ?? new Set<ArrayBuffer>()
      familyRegistrations.add(data)
      registrations.set(family, familyRegistrations)
      this.providerRegistrations.set(provider, registrations)
      this.registrationGeneration++
      return true
    } catch {
      return false
    }
  }

  /** Makes a face available to the page's own text, such as fields over canvas labels. */
  registerFontInBrowser(family: string, style: string, data: ArrayBuffer) {
    if (!IS_BROWSER) return
    const weight = styleToWeight(style)
    const italic = style.toLowerCase().includes('italic') ? 'italic' : 'normal'
    const face = new FontFace(family, data, {
      weight: String(weight),
      style: italic
    })
    face
      .load()
      .then(() => document.fonts.add(face))
      .catch(() => {
        console.warn(`Failed to load font "${family}" (${style})`)
      })
  }
}

export const fontManager = new FontManager()
