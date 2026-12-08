---
title: Paint, erase, select and retouch photos
description: Paint on images and shapes with a brush, eraser, fill bucket and colour picker, make marquee and magic wand selections, mask from a selection, and retouch with the clone stamp and healing brush.
layout: help
help:
  category: photo
  order: 1
  keywords: [brush, paint, eraser, erase, fill bucket, color picker, eyedropper, marquee, magic wand, selection, mask, feather, clone, clone stamp, healing brush, retouch, affinity, photoshop, pixels]
  related: [photo-adjustments, shapes-booleans, image-trace]
---

# Paint, erase, select and retouch photos

Lawha's pixel tools work like Affinity Photo and Photoshop, on their keys. They paint on a **paint layer** kept in the layer's fill, so the original image is not changed and every stroke can be undone. You can paint on images and on rectangles, ellipses, polygons, stars, vectors, frames and components.

## Paint and erase

1. Select the layer.
2. Press <kbd>B</kbd> for the **Paint brush**, <kbd>E</kbd> for the **Eraser**, <kbd>G</kbd> for the **Fill bucket** or <kbd>I</kbd> for the **Color picker**.
3. In the tool options just above the toolbar set **Color**, **Size**, **Hardness** and **Opacity**. The fill bucket also has **Tolerance** and **Contiguous**.
4. Drag on the layer to paint. The colour picker takes the colour under the pointer for the brush.

## Select pixels

1. Press <kbd>M</kbd> for the **Rectangular marquee**; press <kbd>M</kbd> again for the **Elliptical marquee**. Press <kbd>W</kbd> for the **Magic wand**, which selects similar colours using **Tolerance** and **Contiguous**.
2. Drag (or click with the wand) to select. Painting then stays inside the selection.
3. Use **Select all**, **Deselect** or **Invert selection** in the tool options.

## Mask from a selection

1. Make a selection.
2. Choose **Mask from selection**. Set **Feather** to soften the edge, or **Invert mask** to swap what is hidden.

## Clone and heal

1. Press <kbd>S</kbd> for **Clone** or <kbd>J</kbd> for the **Healing brush**.
2. <kbd>Alt</kbd>-click to set the source.
3. Paint over the area to fix. The healing brush blends the copied texture with the colours around it.
4. Turn on **Sample all layers** to copy from everything visible, not only this layer.

## Tips

- **Smooth when resized** keeps painted pixels smooth when you scale the layer.
- A paint layer is at most 4096 pixels on its longest edge.
