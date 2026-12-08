---
title: Selecting layers
description: Click, marquee, deep-select, select children, parents and siblings, select all or the inverse, and select layers that look alike.
layout: help
help:
  category: basics
  order: 2
  keywords: [select, selection, select similar, select same, select only, matching layers, marquee, deep select, select all, select inverse, select similar, multi-select, shift click, mixed]
  related: [layers-panel, canvas-basics, shortcuts]
---

# Selecting layers

Most edits act on the selection, so knowing how to select quickly saves time.

## Select on the canvas

1. Click a layer. Inside a top-level frame, a click selects that frame's direct child; double-click to go one level deeper.
2. <kbd>⌘</kbd>-click (<kbd>Ctrl</kbd>-click on Windows and Linux) selects the deepest layer under the pointer.
3. <kbd>Shift</kbd>-click adds a layer to the selection or removes it.
4. Drag on empty canvas to draw a marquee; every layer it touches is selected when you release.
5. Click empty canvas or press <kbd>Esc</kbd> to deselect.

## Move through the tree with the keyboard

| Action | Keys |
| --- | --- |
| Select children | <kbd>Enter</kbd> |
| Select parent | <kbd>⇧</kbd><kbd>Enter</kbd> or <kbd>\\</kbd> |
| Next / previous sibling | <kbd>Tab</kbd> / <kbd>⇧</kbd><kbd>Tab</kbd> |
| Select all | <kbd>⌘</kbd><kbd>A</kbd> |
| Select inverse | <kbd>⇧</kbd><kbd>⌘</kbd><kbd>A</kbd> |

<kbd>Enter</kbd> on a vector edits its path and on text edits the text.

## Select layers that look alike

::: info Arriving with the Select Similar update
These commands are on the `feat/select-similar` branch and arrive with the next update.
:::

- **Select similar** (<kbd>⌘</kbd><kbd>⌥</kbd><kbd>A</kbd>, <kbd>Ctrl</kbd><kbd>Alt</kbd><kbd>A</kbd> on Windows and Linux) selects every layer of the selection's type on the page, and instances of the same main component.
- **Edit → Select same** picks what must match: **Same type**, **Same font**, **Same font and weight**, **Same font and size**, **Same fill**, **Same stroke**, **Same text style**, **Same effect style**, **Same main component** or **Same name**. Turn on **Only inside the parent frame** to stay in the current frame.
- Both are in the canvas's right-click menu, the Edit menu and the command palette.

### Marquee that picks one kind of layer

1. Hold <kbd>⌥</kbd><kbd>⇧</kbd> (<kbd>Alt</kbd><kbd>Shift</kbd>) while you drag a marquee, or choose **Edit → Select only** and a kind: **Same type as selection**, **Text**, **Shapes**, **Images**, **Frames** or **Components and instances**.
2. The marquee selects only that kind of layer inside the area, at any depth and by its rotated outline, skipping the shapes and frames it overlaps and hidden or locked layers.
3. A label at the pointer names the filter and counts the layers. While **Select only** is set, a chip above the toolbar shows it; click it (**Select all layers again**) to turn it off.

You can also select layers by font, colour, style or state with the Layers panel filter and **Select all matches**; see [Layers panel search and filter](./layers-panel). AI and MCP do the same with the `select_similar` tool.

## Edit several layers at once

With several layers selected the Properties panel shows what they share and reads **Mixed** where they differ. A change applies to all of them in one undo step. **Selection colors** lists every colour in the selection; changing one recolours it everywhere.

## Tips

- Locked layers cannot be selected on the canvas; unlock them in the Layers panel.
- Hold <kbd>Space</kbd> while dragging to keep layers in their current frame, and <kbd>Shift</kbd> to move along one axis.
