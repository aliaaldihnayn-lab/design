---
title: Layers panel, search and filter
description: Find layers by name, type, font, fill colour, style, appearance and state, on this page or every page, and select all matches.
layout: help
help:
  category: basics
  order: 3
  keywords: [layers, layer panel, search layers, filter layers, find layers, hidden, locked, rename, reorder, regex, flat list, missing font, drag out]
  related: [selection, fonts, troubleshooting]
---

# Layers panel, search and filter

The Layers panel shows the page as a tree: frames contain their layers, and a layer higher in the list is drawn on top.

## Work with the tree

- Click a layer to select it; the canvas and the panel stay in sync.
- Drag a layer to reorder it or move it into another frame.
- Double-click a name to rename it; <kbd>Enter</kbd> saves and <kbd>Esc</kbd> cancels. <kbd>⌘</kbd><kbd>R</kbd> renames the selection.
- Click the eye to hide or show a layer (<kbd>⇧</kbd><kbd>⌘</kbd><kbd>H</kbd>) and the lock to lock it (<kbd>⇧</kbd><kbd>⌘</kbd><kbd>L</kbd>).

## Search layers

1. Click **Search layers** at the top of the panel and type part of a name.
2. Matches are shown in the tree, or turn on **Flat list** to see them as one list.
3. Turn on **Regular expression** to search with a pattern; an invalid pattern says **Invalid pattern**.
4. Choose **Look in**: **This page** or **All pages**.
5. Click **Select all matches** to select them on the canvas.

## Filter layers

Click **Filter layers** and combine any of these filters:

| Filter | Picks layers that… |
| --- | --- |
| **Type** | are frames, sections, groups, components, instances, text, rectangles, ellipses, polygons, lines, vectors, images, masks, slices, stickies, shapes or connectors |
| **Font** | use a font family and style, or a **Missing font** |
| **Fill color** | use a solid fill colour |
| **Styles** | use a shared style |
| **Appearance** | have a stroke, have effects, or are bound to a variable |
| **State** | are hidden, locked, have interactions, user stories or comments, or were edited recently |

Each filter shows as a chip; click its × to remove it, or **Clear all**.

## Dragging a layer out of a frame

A layer dragged out of a frame that clips its content stays visible while it moves and is drawn above the canvas until you drop it on the page or another frame.

## Tips

- Filter by **Font → Missing font** to find every text layer that is not drawn in its own font.
- AI and MCP find layers the same way with the `find_layers` tool.
