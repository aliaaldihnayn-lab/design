import { expect, test, useEditorSetupWithClear } from '#tests/e2e/fixtures'
import {
  buildLayers,
  currentPageId,
  dragOnPage,
  parentsOf,
  type LayerSpec
} from '#tests/helpers/canvas/move-driver'
import { findVanishedLayers, forceFullRedraw } from '#tests/helpers/canvas/vanish'

/**
 * Moving a layer out of the frame that clips it, as in Figma: it stays in sight while it is
 * dragged, lands on the page or in the frame under the pointer where it was dropped, and stays in
 * sight there.
 */
const editor = useEditorSetupWithClear('/?test&no-rulers')

const RED = { r: 0.9, g: 0.1, b: 0.1 }
const BLUE = { r: 0.1, g: 0.3, b: 0.9 }
const WHITE = { r: 1, g: 1, b: 1 }
const GREEN = { r: 0.1, g: 0.7, b: 0.3 }

function frameWith(...children: LayerSpec[]): LayerSpec[] {
  return [
    { key: 'frame', type: 'FRAME', x: 80, y: 80, width: 200, height: 200, color: WHITE },
    ...children
  ]
}

/** Nothing on the canvas is missing, as drawn now and as drawn again from scratch. */
async function expectNothingVanished(only?: string[]) {
  await expect.poll(() => findVanishedLayers(editor.page, only)).toEqual([])
  await forceFullRedraw(editor.page)
  await expect.poll(() => findVanishedLayers(editor.page, only)).toEqual([])
}

async function layerNames() {
  return editor.page.getByTestId('layers-item').allTextContents()
}

test('a layer dragged out of a clipping frame stays in sight and lands on the page', async () => {
  const ids = await buildLayers(
    editor.page,
    frameWith({
      key: 'red',
      type: 'RECTANGLE',
      parent: 'frame',
      x: 20,
      y: 20,
      width: 60,
      height: 60,
      color: RED
    })
  )
  let during: Awaited<ReturnType<typeof findVanishedLayers>> = []
  await dragOnPage(
    editor.page,
    { x: 130, y: 130 },
    { x: 480, y: 130 },
    {
      during: async () => {
        during = await findVanishedLayers(editor.page, [ids.red], { dragged: [ids.red] })
      }
    }
  )
  // While dragged, its frame's clip would have hidden it.
  expect(during).toEqual([])
  expect(await parentsOf(editor.page, [ids.red])).toEqual([await currentPageId(editor.page)])
  await expectNothingVanished()
  editor.canvas.assertNoErrors()
})

test('a layer dragged within its frame stays its child', async () => {
  const ids = await buildLayers(
    editor.page,
    frameWith({
      key: 'red',
      type: 'RECTANGLE',
      parent: 'frame',
      x: 20,
      y: 20,
      width: 60,
      height: 60,
      color: RED
    })
  )
  await dragOnPage(editor.page, { x: 130, y: 130 }, { x: 200, y: 200 })
  expect(await parentsOf(editor.page, [ids.red])).toEqual([ids.frame])
  await expectNothingVanished()
})

test('a layer dragged from one frame into another joins it', async () => {
  const ids = await buildLayers(editor.page, [
    ...frameWith({
      key: 'red',
      type: 'RECTANGLE',
      parent: 'frame',
      x: 20,
      y: 20,
      width: 60,
      height: 60,
      color: RED
    }),
    { key: 'other', type: 'FRAME', x: 400, y: 80, width: 200, height: 200, color: WHITE }
  ])
  await dragOnPage(editor.page, { x: 130, y: 130 }, { x: 480, y: 160 })
  expect(await parentsOf(editor.page, [ids.red])).toEqual([ids.other])
  await expectNothingVanished()
})

test('a layer leaving an auto layout frame leaves its flow and stays in sight', async () => {
  const ids = await buildLayers(editor.page, [
    {
      key: 'frame',
      type: 'FRAME',
      x: 80,
      y: 80,
      width: 220,
      height: 80,
      color: WHITE,
      layoutMode: 'HORIZONTAL'
    },
    {
      key: 'red',
      type: 'RECTANGLE',
      parent: 'frame',
      x: 0,
      y: 0,
      width: 50,
      height: 50,
      color: RED
    },
    {
      key: 'blue',
      type: 'RECTANGLE',
      parent: 'frame',
      x: 0,
      y: 0,
      width: 50,
      height: 50,
      color: BLUE
    }
  ])
  let during: Awaited<ReturnType<typeof findVanishedLayers>> = []
  await dragOnPage(
    editor.page,
    { x: 115, y: 115 },
    { x: 200, y: 400 },
    {
      during: async () => {
        during = await findVanishedLayers(editor.page, [ids.red], { dragged: [ids.red] })
      }
    }
  )
  expect(during).toEqual([])
  expect(await parentsOf(editor.page, [ids.red, ids.blue])).toEqual([
    await currentPageId(editor.page),
    ids.frame
  ])
  await expectNothingVanished()
})

test('a layer dragged out of nested clipping frames stays in sight', async () => {
  const ids = await buildLayers(editor.page, [
    ...frameWith(),
    {
      key: 'inner',
      type: 'FRAME',
      parent: 'frame',
      x: 20,
      y: 20,
      width: 120,
      height: 120,
      color: { r: 0.95, g: 0.9, b: 0.8 }
    },
    {
      key: 'red',
      type: 'RECTANGLE',
      parent: 'inner',
      x: 20,
      y: 20,
      width: 50,
      height: 50,
      color: RED
    }
  ])
  // A click picks the inner frame; the red square is picked as a double click would.
  await editor.page.evaluate((id) => window.lawha?.getStore?.().select([id]), ids.red)
  let during: Awaited<ReturnType<typeof findVanishedLayers>> = []
  await dragOnPage(
    editor.page,
    { x: 145, y: 145 },
    { x: 500, y: 145 },
    {
      during: async () => {
        during = await findVanishedLayers(editor.page, [ids.red], { dragged: [ids.red] })
      }
    }
  )
  expect(during).toEqual([])
  expect(await parentsOf(editor.page, [ids.red])).toEqual([await currentPageId(editor.page)])
  await expectNothingVanished()
})

test('a layer dragged out of a turned clipping frame stays in sight', async () => {
  const ids = await buildLayers(editor.page, [
    {
      key: 'frame',
      type: 'FRAME',
      x: 80,
      y: 80,
      width: 200,
      height: 200,
      color: WHITE,
      rotation: 30
    },
    {
      key: 'red',
      type: 'RECTANGLE',
      parent: 'frame',
      x: 70,
      y: 70,
      width: 60,
      height: 60,
      color: RED
    }
  ])
  // The frame turns about its centre, which the red square shares.
  let during: Awaited<ReturnType<typeof findVanishedLayers>> = []
  await dragOnPage(
    editor.page,
    { x: 180, y: 180 },
    { x: 560, y: 180 },
    {
      during: async () => {
        during = await findVanishedLayers(editor.page, [ids.red], { dragged: [ids.red] })
      }
    }
  )
  expect(during).toEqual([])
  expect(await parentsOf(editor.page, [ids.red])).toEqual([await currentPageId(editor.page)])
  await expectNothingVanished()
})

test('a layer dragged out of a group in a frame leaves both', async () => {
  const ids = await buildLayers(editor.page, [
    ...frameWith(),
    { key: 'group', type: 'GROUP', parent: 'frame', x: 0, y: 0, width: 0, height: 0 },
    {
      key: 'red',
      type: 'RECTANGLE',
      parent: 'group',
      x: 20,
      y: 20,
      width: 50,
      height: 50,
      color: RED
    },
    {
      key: 'blue',
      type: 'RECTANGLE',
      parent: 'group',
      x: 90,
      y: 20,
      width: 50,
      height: 50,
      color: BLUE
    }
  ])
  // Enter the group to pick one of its layers, as a double click does.
  await editor.page.evaluate((id) => window.lawha?.getStore?.().select([id]), ids.red)
  let during: Awaited<ReturnType<typeof findVanishedLayers>> = []
  await dragOnPage(
    editor.page,
    { x: 125, y: 125 },
    { x: 500, y: 125 },
    {
      during: async () => {
        during = await findVanishedLayers(editor.page, [ids.red], { dragged: [ids.red] })
      }
    }
  )
  expect(during).toEqual([])
  expect(await parentsOf(editor.page, [ids.red])).toEqual([await currentPageId(editor.page)])
  await expectNothingVanished()
})

test('several layers dragged out of a frame together stay in sight', async () => {
  const ids = await buildLayers(
    editor.page,
    frameWith(
      {
        key: 'red',
        type: 'RECTANGLE',
        parent: 'frame',
        x: 20,
        y: 20,
        width: 50,
        height: 50,
        color: RED
      },
      {
        key: 'blue',
        type: 'RECTANGLE',
        parent: 'frame',
        x: 20,
        y: 100,
        width: 50,
        height: 50,
        color: BLUE
      }
    )
  )
  await editor.page.evaluate(
    (selected) => window.lawha?.getStore?.().select(selected),
    [ids.red, ids.blue]
  )
  let during: Awaited<ReturnType<typeof findVanishedLayers>> = []
  await dragOnPage(
    editor.page,
    { x: 125, y: 125 },
    { x: 500, y: 125 },
    {
      during: async () => {
        during = await findVanishedLayers(editor.page, [ids.red, ids.blue], {
          dragged: [ids.red, ids.blue]
        })
      }
    }
  )
  expect(during).toEqual([])
  const pageId = await currentPageId(editor.page)
  expect(await parentsOf(editor.page, [ids.red, ids.blue])).toEqual([pageId, pageId])
  await expectNothingVanished()
})

test('an Alt drag out of a frame leaves the original and shows the copy', async () => {
  const ids = await buildLayers(
    editor.page,
    frameWith({
      key: 'red',
      type: 'RECTANGLE',
      parent: 'frame',
      x: 20,
      y: 20,
      width: 60,
      height: 60,
      color: RED
    })
  )
  await editor.page.evaluate((id) => window.lawha?.getStore?.().select([id]), ids.red)
  let during: Awaited<ReturnType<typeof findVanishedLayers>> = []
  await dragOnPage(
    editor.page,
    { x: 130, y: 130 },
    { x: 480, y: 130 },
    {
      alt: true,
      during: async () => {
        // The drag holds the copy, which the duplicate selected.
        const copy = await editor.page.evaluate(() => [
          ...(window.lawha?.getStore?.().state.selectedIds ?? [])
        ])
        during = await findVanishedLayers(editor.page, undefined, { dragged: copy })
      }
    }
  )
  expect(during).toEqual([])
  const copies = await editor.page.evaluate(() => {
    const store = window.lawha?.getStore?.()
    if (!store) throw new Error('Lawha store not initialized')
    return [...store.state.selectedIds].map((id) => store.graph.getNode(id)?.parentId)
  })
  expect(copies).toEqual([await currentPageId(editor.page)])
  expect(await parentsOf(editor.page, [ids.red])).toEqual([ids.frame])
  await expectNothingVanished()
})

test('undoing a move out of a frame puts the layer back in one step', async () => {
  const ids = await buildLayers(
    editor.page,
    frameWith({
      key: 'red',
      type: 'RECTANGLE',
      parent: 'frame',
      x: 20,
      y: 20,
      width: 60,
      height: 60,
      color: RED
    })
  )
  await dragOnPage(editor.page, { x: 130, y: 130 }, { x: 480, y: 130 })
  // The layers panel lists the page's top layer first: the square, out of the frame.
  await expect.poll(layerNames).toEqual(['Rectangle 1', 'Frame 1'])
  await editor.canvas.undo()
  expect(await parentsOf(editor.page, [ids.red])).toEqual([ids.frame])
  expect(
    await editor.page.evaluate((id) => {
      const node = window.lawha?.getStore?.().graph.getNode(id)
      return node && { x: node.x, y: node.y }
    }, ids.red)
  ).toEqual({ x: 20, y: 20 })
  await expect.poll(async () => (await layerNames())[0]).toBe('Frame 1')
  await expectNothingVanished()
  await editor.canvas.redo()
  expect(await parentsOf(editor.page, [ids.red])).toEqual([await currentPageId(editor.page)])
  await expectNothingVanished()
})

test('text dragged out of a frame stays in sight, Arabic and Latin', async () => {
  const ids = await buildLayers(
    editor.page,
    frameWith(
      {
        key: 'latin',
        type: 'TEXT',
        parent: 'frame',
        x: 20,
        y: 20,
        width: 120,
        height: 30,
        text: 'Energy',
        color: GREEN
      },
      {
        key: 'arabic',
        type: 'TEXT',
        parent: 'frame',
        x: 20,
        y: 100,
        width: 120,
        height: 30,
        text: 'الطاقة',
        color: GREEN
      }
    )
  )
  for (const [id, from, to] of [
    [ids.latin, { x: 140, y: 115 }, { x: 520, y: 115 }],
    [ids.arabic, { x: 140, y: 195 }, { x: 520, y: 260 }]
  ] as const) {
    await editor.page.evaluate((id) => window.lawha?.getStore?.().select([id]), id)
    let during: Awaited<ReturnType<typeof findVanishedLayers>> = []
    await dragOnPage(editor.page, from, to, {
      during: async () => {
        during = await findVanishedLayers(editor.page, [id], { dragged: [id] })
      }
    })
    expect(during).toEqual([])
  }
  const pageId = await currentPageId(editor.page)
  expect(await parentsOf(editor.page, [ids.latin, ids.arabic])).toEqual([pageId, pageId])
  await expectNothingVanished()
})
