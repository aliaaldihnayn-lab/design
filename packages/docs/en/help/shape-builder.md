---
title: Shape Builder
description: Merge or remove the regions where shapes overlap by dragging across them, as in Illustrator.
layout: help
help:
  category: drawing
  order: 3
  keywords: [shape builder, merge shapes, remove region, overlap, illustrator, combine, regions]
  related: [shapes-booleans, pen-and-vectors, distort-paths]
---

# Shape Builder

The Shape Builder splits overlapping shapes into the regions you can see and lets you merge or delete those regions directly on the canvas.

## How to use it

1. Select two or more shapes that overlap and share one parent.
2. Press <kbd>⇧</kbd><kbd>M</kbd> or pick **Shape builder** from the toolbar.
3. Hover: the region under the pointer is highlighted.
4. Click a region, or drag across several regions, to **merge** them into one shape.
5. Hold <kbd>Alt</kbd> (<kbd>⌥</kbd>) while you click or drag to **delete** the regions instead.
6. Press <kbd>V</kbd> to go back to the Move tool.

Each merge or delete is one undo step.

## Tips

- Only layers with an area take part; a lone line or an empty group does not.
- For exact boolean groups that stay editable, use **Union**, **Subtract**, **Intersect** and **Exclude**; see [Shapes and booleans](./shapes-booleans).
