---
title: Selecting layers
description: Click, marquee, deep-select, select children, parents and siblings, select all or the inverse, and select layers that look alike.
layout: help
help:
  category: basics
  order: 2
  keywords: [select, selection, marquee, deep select, select all, select inverse, select similar, multi-select, shift click, mixed]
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

To select every layer of one kind, such as all text in one font or all layers with one fill colour, use the Layers panel filter and **Select all matches**; see [Layers panel search and filter](./layers-panel).

::: info Select similar
A **Select similar** command and a marquee that picks only one type of layer are being built on the `feat/select-similar` branch and are not in this version yet. This section will describe them once they ship.
:::

## Edit several layers at once

With several layers selected the Properties panel shows what they share and reads **Mixed** where they differ. A change applies to all of them in one undo step. **Selection colors** lists every colour in the selection; changing one recolours it everywhere.

## Tips

- Locked layers cannot be selected on the canvas; unlock them in the Layers panel.
- Hold <kbd>Space</kbd> while dragging to keep layers in their current frame, and <kbd>Shift</kbd> to move along one axis.
