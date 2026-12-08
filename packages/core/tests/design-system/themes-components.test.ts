import { describe, expect, test } from 'bun:test'

import { converter } from 'culori'

import { FigmaAPI, type FigmaComponentSetNode, type FigmaNodeProxy } from '@lawha/core/figma-api'
import { ALL_TOOLS } from '@lawha/core/tools'
import { SceneGraph } from '@lawha/scene-graph'
import { getSharedStyles } from '@lawha/scene-graph/shared-styles'
import { pixelLength } from '@lawha/scene-graph/text'

import { darkColor } from '#core/design-system/themes'

const toOKLCH = converter('oklch')
const lightness = (c: { r: number; g: number; b: number }) => toOKLCH({ mode: 'rgb', ...c }).l

function must<T>(value: T | null | undefined): T {
  if (value == null) throw new Error('expected a value')
  return value
}

const build = must(ALL_TOOLS.find((tool) => tool.name === 'build_design_system'))

/** What the build reports about its component sets. */
interface ComponentsReport {
  components: { name: string; id: string; variants: number; properties: string[] }[]
}

const hex = (h: string) => ({
  r: Number.parseInt(h.slice(1, 3), 16) / 255,
  g: Number.parseInt(h.slice(3, 5), 16) / 255,
  b: Number.parseInt(h.slice(5, 7), 16) / 255,
  a: 1
})
const fill = (h: string) => [{ type: 'SOLID' as const, color: hex(h), opacity: 1, visible: true }]

/** A screen with a white background, dark and grey text at 28/16/12, and an indigo button. */
const isComponentSet = (node: FigmaNodeProxy): node is FigmaComponentSetNode =>
  node.type === 'COMPONENT_SET'

function design() {
  const graph = new SceneGraph()
  const page = graph.getPages()[0].id
  const screen = graph.createNode('FRAME', page, {
    name: 'Home',
    width: 390,
    height: 844,
    fills: fill('#FFFFFF'),
    paddingLeft: 24,
    paddingTop: 16
  })
  const texts: string[] = []
  const text = (size: number, weight: number, color: string) => {
    const node = graph.createNode('TEXT', screen.id, {
      name: `Text ${size}`,
      text: 'Hello',
      fontFamily: 'Inter',
      fontSize: size,
      fontWeight: weight,
      lineHeight: pixelLength(Math.round(size * 1.5)),
      fills: fill(color)
    })
    texts.push(node.id)
  }
  text(28, 700, '#111111')
  for (let i = 0; i < 3; i++) text(16, 400, '#111111')
  text(12, 400, '#6B7280')
  graph.createNode('FRAME', screen.id, {
    name: 'Button',
    width: 342,
    height: 52,
    cornerRadius: 8,
    fills: fill('#4F46E5')
  })
  graph.createNode('FRAME', screen.id, {
    name: 'Card',
    width: 342,
    height: 52,
    cornerRadius: 8,
    fills: fill('#4F46E5')
  })
  return { figma: new FigmaAPI(graph), graph, texts }
}

describe('dark mode', () => {
  test('dark values swap surfaces and text and lift brand colours', async () => {
    const background = darkColor('color/background', hex('#FFFFFF'))
    const textPrimary = darkColor('color/text/primary', hex('#111111'))
    const primary = darkColor('color/primary', hex('#4F46E5'))
    expect(lightness(background)).toBeLessThan(0.25)
    expect(lightness(textPrimary)).toBeGreaterThan(0.85)
    expect(lightness(primary)).toBeGreaterThan(lightness(hex('#4F46E5')))
    const hue = (c: { r: number; g: number; b: number }) => toOKLCH({ mode: 'rgb', ...c }).h ?? 0
    expect(Math.abs(hue(primary) - hue(hex('#4F46E5')))).toBeLessThan(6)
  })

  test('the build gives the collection Light and Dark modes with a value for each colour', async () => {
    const { figma } = design()
    const out = (await build.execute(figma, {})) as {
      collection: string
      modes: { light: string; dark: string }
    }
    const collection = must(figma.variables.getVariableCollectionById(out.collection))
    expect(collection.modes.map((mode) => mode.name)).toEqual(['Light', 'Dark'])
    const background = must(
      figma.variables.getLocalVariables().find((v) => v.name === 'color/background')
    )
    const light = background.valuesByMode[out.modes.light] as { r: number; g: number; b: number }
    const dark = background.valuesByMode[out.modes.dark] as { r: number; g: number; b: number }
    expect(lightness(light)).toBeGreaterThan(0.95)
    expect(lightness(dark)).toBeLessThan(0.25)
    // Building again keeps the two modes.
    await build.execute(figma, {})
    expect(collection.modes).toHaveLength(2)
  })

  test('the docs page shows a Dark copy of the colours set to the Dark mode', async () => {
    const { figma, graph } = design()
    const out = (await build.execute(figma, {})) as {
      docsPage: string
      darkPreview: string
      modes: { dark: string }
      collection: string
    }
    const preview = must(graph.getNode(out.darkPreview))
    expect(preview.name).toBe('Colors · Dark')
    expect(preview.variableModes[out.collection]).toBe(out.modes.dark)
    const labels = preview.childIds.map((id) => must(graph.getNode(id)).name)
    expect(labels.some((name) => name.startsWith('#'))).toBe(false)
  })
})

describe('text styles', () => {
  test('the type scale becomes shared text styles that the text layers use', async () => {
    const { figma, graph, texts } = design()
    const out = (await build.execute(figma, {})) as {
      textStyles: { styles: { name: string; id: string }[]; created: number; linked: number }
    }
    expect(out.textStyles.styles.map((s) => s.name)).toEqual([
      'Type/h1',
      'Type/body',
      'Type/caption'
    ])
    expect(out.textStyles.linked).toBe(5)
    const styles = getSharedStyles(graph, 'text')
    expect(styles.map((s) => s.name).sort()).toEqual(['Type/body', 'Type/caption', 'Type/h1'])
    const h1 = must(styles.find((s) => s.name === 'Type/h1'))
    const node = must(graph.getNode(h1.nodeId))
    expect(node).toMatchObject({ fontSize: 28, fontWeight: 700, fontFamily: 'Inter' })
    expect(node.boundVariables.fontSize).toBeDefined()
    // The weight is bound too: changing the weight variable restyles the style.
    const weight = must(
      figma.variables.getLocalVariables().find((v) => v.name === 'type/h1/weight')
    )
    expect(node.boundVariables.fontWeight).toBe(weight.id)
    weight.setValueForMode(
      must(figma.variables.getVariableCollectionById(weight.variableCollectionId)).defaultModeId,
      500
    )
    expect(must(graph.getNode(h1.nodeId)).fontWeight).toBe(500)
    expect(must(graph.getNode(texts[0])).textStyleId).toBe(h1.id)

    // Building again updates the same styles, and the layers keep them.
    const again = (await build.execute(figma, {})) as {
      textStyles: { created: number; updated: number }
    }
    expect(again.textStyles).toMatchObject({ created: 0, updated: 3 })
    expect(getSharedStyles(graph, 'text')).toHaveLength(3)
    expect(must(graph.getNode(texts[0])).textStyleId).toBe(h1.id)
  })
})

describe('components', () => {
  test('Button, Input and Badge are component sets with variants bound to the tokens', async () => {
    const { figma, graph } = design()
    const out = (await build.execute(figma, {})) as {
      components: { name: string; id: string; variants: number; properties: string[] }[]
    }
    expect(out.components.map((c) => [c.name, c.variants])).toEqual([
      ['Button', 9],
      ['Input', 4],
      ['Badge', 3]
    ])
    const button = must(figma.getNodeById(out.components[0].id))
    expect(button.type).toBe('COMPONENT_SET')
    if (!isComponentSet(button)) throw new Error('not a component set')
    const definitions = button.componentPropertyDefinitions
    expect(definitions.Variant.variantOptions).toEqual(['Primary', 'Secondary', 'Ghost'])
    expect(definitions.State.variantOptions).toEqual(['Default', 'Hover', 'Disabled'])
    const labelKey = must(Object.keys(definitions).find((key) => key.startsWith('Label#')))
    expect(definitions[labelKey]).toMatchObject({ type: 'TEXT', defaultValue: 'Button' })

    const primary = must(
      figma.variables.getLocalVariables().find((v) => v.name === 'color/primary')
    )
    const variants = must(graph.getNode(button.id)).childIds.map((id) => must(graph.getNode(id)))
    const primaryDefault = must(variants.find((v) => v.name === 'Variant=Primary, State=Default'))
    expect(primaryDefault.boundVariables['fills/0/color']).toBe(primary.id)
    const disabled = must(variants.find((v) => v.name === 'Variant=Ghost, State=Disabled'))
    expect(disabled.opacity).toBe(0.4)

    // An instance's label follows the Label property.
    const component = must(figma.getNodeById(primaryDefault.id))
    if (component.type !== 'COMPONENT') throw new Error('not a component')
    const instance = component.createInstance()
    instance.setProperties({ [labelKey]: 'Pay now' })
    const label = must(instance.findOne((n) => n.type === 'TEXT'))
    expect(label.characters).toBe('Pay now')
  })

  test('components can be left out, and go on a Components page without the docs page', async () => {
    const { figma } = design()
    expect(
      ((await build.execute(figma, { components: false })) as ComponentsReport).components
    ).toEqual([])
    const { figma: other, graph } = design()
    const out = (await build.execute(other, { docs: false })) as ComponentsReport
    expect(out.components.map((c) => c.name)).toEqual(['Button', 'Input', 'Badge'])
    const page = must(graph.getPages().find((p) => p.name === 'Components'))
    expect(must(graph.getNode(out.components[0].id)).parentId).toBe(page.id)
    expect(graph.getPages().some((p) => p.name === 'Design System')).toBe(false)
  })

  test('Badge padding and its pill radius are bound to the scale', async () => {
    const { figma, graph } = design()
    await build.execute(figma, { docs: false, components: false })
    const collection = must(
      figma.variables.getLocalVariableCollections().find((c) => c.name === 'Design System')
    )
    const scale: [string, number][] = [
      ['space/4', 4],
      ['space/12', 12],
      ['radius/full', 9999]
    ]
    const ids = new Map<string, string>()
    for (const [name, value] of scale) {
      const variable = figma.variables.createVariable(name, collection, 'FLOAT')
      variable.setValueForMode(collection.defaultModeId, value)
      ids.set(name, variable.id)
    }
    const create = must(ALL_TOOLS.find((tool) => tool.name === 'create_component_sets'))
    const out = create.execute(figma, { sets: ['Badge'] }) as ComponentsReport
    const badge = must(graph.getNode(out.components[0].id))
    for (const id of badge.childIds) {
      const variant = must(graph.getNode(id))
      expect(variant).toMatchObject({ paddingLeft: 12, paddingTop: 4, cornerRadius: 9999 })
      expect(variant.boundVariables).toMatchObject({
        paddingLeft: ids.get('space/12'),
        paddingRight: ids.get('space/12'),
        paddingTop: ids.get('space/4'),
        paddingBottom: ids.get('space/4'),
        topLeftRadius: ids.get('radius/full'),
        bottomRightRadius: ids.get('radius/full')
      })
    }
  })
})

describe('component sets on demand', () => {
  const create = must(ALL_TOOLS.find((tool) => tool.name === 'create_component_sets'))

  test('sets are made on the current page, bound to the existing collection', async () => {
    const { figma, graph } = design()
    await build.execute(figma, { docs: false, components: false })
    const page = figma.currentPage.id
    const out = create.execute(figma, { sets: ['Badge', 'Button'] }) as ComponentsReport & {
      page: string
      collection: string | null
    }
    expect(out.page).toBe(page)
    expect(out.collection).toBe('Design System')
    expect(out.components.map((c) => c.name)).toEqual(['Button', 'Badge'])
    const primary = must(
      figma.variables.getLocalVariables().find((v) => v.name === 'color/primary')
    )
    const button = must(graph.getNode(out.components[0].id))
    expect(button.parentId).toBe(page)
    const primaryDefault = must(
      button.childIds
        .map((id) => must(graph.getNode(id)))
        .find((v) => v.name === 'Variant=Primary, State=Default')
    )
    expect(primaryDefault.boundVariables['fills/0/color']).toBe(primary.id)
    // Placed below the design, not over it.
    const screen = must(graph.getChildren(page).find((n) => n.name === 'Home'))
    expect(button.y).toBeGreaterThanOrEqual(screen.y + screen.height)
  })

  test('without a design system the sets use plain values', async () => {
    const { figma, graph } = design()
    const out = create.execute(figma, { page: 'components' }) as ComponentsReport & {
      collection: string | null
    }
    expect(out.collection).toBeNull()
    expect(out.components).toHaveLength(3)
    const badge = must(graph.getNode(out.components[2].id))
    expect(Object.keys(must(graph.getNode(badge.childIds[0])).boundVariables)).toEqual([])
  })

  test('building again restyles the sets in place, so their instances keep their component', async () => {
    for (const options of [{}, { docs: false }]) {
      const { figma, graph } = design()
      const first = (await build.execute(figma, options)) as ComponentsReport
      const button = must(graph.getNode(first.components[0].id))
      const variant = must(graph.getNode(button.childIds[0]))
      const page = graph.getPages()[0].id
      const instance = must(graph.createInstance(variant.id, page, { x: 800 }))
      // The brand colour changes, and the system is built again.
      const cta = must(
        [...graph.nodes.values()].find((n) => n.name === 'Button' && n.type === 'FRAME')
      )
      graph.updateNode(cta.id, { fills: fill('#DC2626') })
      const again = (await build.execute(figma, options)) as ComponentsReport

      expect(again.components.map((c) => c.id)).toEqual(first.components.map((c) => c.id))
      const sets = [...graph.nodes.values()].filter((n) => n.type === 'COMPONENT_SET')
      expect(sets.map((n) => n.name)).toEqual(['Button', 'Input', 'Badge'])
      expect(must(graph.getNode(instance.id)).componentId).toBe(variant.id)
      expect(graph.getNode(variant.id)?.parentId).toBe(button.id)
    }
  })
})
