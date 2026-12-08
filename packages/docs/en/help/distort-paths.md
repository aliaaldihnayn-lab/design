---
title: Distort and paths (warp, envelope mesh, width, blend, offset, patterns)
description: Bend layers with warp presets and an envelope mesh, vary stroke width, blend two shapes, offset paths and fill with patterns.
layout: help
help:
  category: drawing
  order: 4
  keywords: [warp, envelope, mesh, distort, width profile, width tool, variable width, blend, offset path, pattern, pattern fill, tile, arc, wave, flag, bulge, twist, illustrator]
  related: [pen-and-vectors, shape-builder, image-trace]
---

# Distort and paths

These tools live in **Design → Distort & paths** for the selected layer. Most can stay **live**, so you can change them later, or be applied to turn the layer into a plain vector.

## Warp

1. Select a layer and open **Distort & paths → Warp**.
2. Choose a **Warp style**: Arc, Arch, Bulge, Flag, Wave, Fish, Rise, Squeeze or Twist.
3. Set **Bend**, **Horizontal distortion** and **Vertical distortion**.
4. Keep it as a **Live warp**, or choose **Apply warp** to turn the layer into a vector.

## Envelope mesh

1. Choose **Make envelope mesh** and set its **Rows** and **Columns**.
2. Drag the mesh points and their handles on the canvas to reshape the layer.

## Width profile and the Width tool

1. Select a stroked path and choose a **Width profile**: Uniform, Taper start, Taper end, Taper both ends, Bulge or Pinch.
2. Press <kbd>⇧</kbd><kbd>W</kbd> for the Width tool and drag width points along the path.
3. **Apply width profile** turns the stroke into a shape whose width varies along the path.

## Blend

1. Select two layers and choose **Blend the two layers**. Shapes are added that step from the lower layer to the upper one.
2. Set **Steps**, **Spacing** or **Distance**. **Update blend** remakes the steps after you move the ends, **Expand** keeps the steps as ordinary vectors and **Release** removes them and keeps the two ends.

## Offset path

Set the **Offset** and **Joins** (Miter, Round or Bevel) and choose **Offset path**. The outline grown or shrunk by the offset is added under each layer.

## Patterns

1. Select two layers and choose **Fill with the top layer as a pattern** to tile the upper layer across the lower one.
2. Or choose **Pattern** in a fill picker, pick a **Tile** (a layer or component) and set **Scale**, **Rotation**, spacing and offset.

## Tips

- **Release** a live effect to go back to the outline before it.
- To turn an image into vectors see [Image Trace](./image-trace).
