import { describe, expect, test } from 'bun:test'

import { FigmaAPI } from '@lawha/core/figma-api'
import { ALL_TOOLS, CORE_TOOLS, reorderNodes } from '@lawha/core/tools'
import { SceneGraph } from '@lawha/scene-graph'

function setup() {
  const figma = new FigmaAPI(new SceneGraph())
  const frame = figma.createFrame()
  const [a, b, c, d] = ['A', 'B', 'C', 'D'].map((name) => {
    const rect = figma.createRectangle()
    rect.name = name
    frame.appendChild(rect)
    return rect
  })
  const names = () => frame.children.map((child) => child.name)
  return { figma, frame, a, b, c, d, names }
}

describe('reorder_nodes', () => {
  test('is offered to the AI chat and MCP', () => {
    expect(CORE_TOOLS).toContain(reorderNodes)
    expect(ALL_TOOLS).toContain(reorderNodes)
  })

  test('moves layers by one step or to either end, as Arrange does', () => {
    const { figma, a, b, c, names } = setup()
    reorderNodes.execute(figma, { ids: [b.id], to: 'forward' })
    expect(names()).toEqual(['A', 'C', 'B', 'D'])
    reorderNodes.execute(figma, { ids: [b.id], to: 'backward' })
    expect(names()).toEqual(['A', 'B', 'C', 'D'])
    reorderNodes.execute(figma, { ids: [a.id, c.id], to: 'front' })
    expect(names()).toEqual(['B', 'D', 'A', 'C'])
    reorderNodes.execute(figma, { ids: [a.id, c.id], to: 'back' })
    expect(names()).toEqual(['A', 'C', 'B', 'D'])
  })

  test('refuses the layers of an instance, naming its main component', () => {
    const { figma, frame } = setup()
    const component = figma.createComponentFromNode(frame)
    const instance = component.createInstance()
    const [first] = instance.children

    const result = reorderNodes.execute(figma, { ids: [first.id], to: 'front' })
    // The same reason and ways forward the editor offers.
    expect(result).toMatchObject({ instance_id: instance.id, main_component_id: component.id })
    expect(result).toHaveProperty('error', expect.stringContaining(component.name))
    expect(instance.children.map((child) => child.name)).toEqual(['A', 'B', 'C', 'D'])
  })
})
