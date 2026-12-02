import { describe, expect, test } from 'bun:test'

import { fontManager } from '@lawha/core/text'

import { fontFaceDemand, fontResolver } from '#core/text/resolver'

describe('the renderer resolving a face', () => {
  test('draws a commercial family nobody serves with its stand-in, under its own name', async () => {
    // Offline, as every unit test is: no provider serves Helvetica Neue, nor its open twin.
    const family = 'HelveticaNeueLTStd-Roman'
    const demand = fontFaceDemand(family, 'Regular', 'Hello')
    fontResolver.reset(demand)

    const settled = await fontResolver.demand(demand)

    expect(settled).toMatchObject({ state: 'loaded', source: 'stand-in' })
    expect(fontManager.isStyleLoaded(family, 'Regular')).toBe(true)
    expect(fontManager.loadedFontSource(family, 'Regular')).toBe('stand-in')
    expect(fontManager.fontResolution(family, 'Regular')).toMatchObject({
      kind: 'substituted',
      family: 'Inter',
      reason: 'not-free'
    })
  })

  test('a family with no stand-in is still exhausted, to draw in the default family', async () => {
    const demand = fontFaceDemand('Lawha Nobody Has This', 'Regular', 'Hello')
    fontResolver.reset(demand)
    expect((await fontResolver.demand(demand)).state).not.toBe('loaded')
  })
})
