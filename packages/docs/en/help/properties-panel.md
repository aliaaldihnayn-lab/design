---
title: Properties panel and its tabs
description: What each tab of the Properties panel does - Design, Prototype, Adapt, System, Export, Dev, Stories and AI.
layout: help
help:
  category: basics
  order: 4
  keywords: [properties, design tab, prototype tab, adapt, system, export, dev, inspect, code, lint, stories, ai, more, fill, stroke, effects, typography, auto layout, reorder, drag sections, move tabs, panel order, reset panel order]
  related: [prototyping, design-system, dev-mode, user-stories]
---

# Properties panel and its tabs

The Properties panel shows the settings of the selection, split into tabs. When the panel is narrow, tabs that do not fit move into **More**. A tab appears only when it has something to show for the selection.

| Tab | What it holds |
| --- | --- |
| **Design** | Position, layout and auto layout, appearance (opacity, corner radius, blend mode), fill, stroke, effects, typography, masks, component properties, variable modes, **Distort & paths** |
| **Prototype** | Interactions, transitions, scrolling and the interactive kit; see [Prototyping](./prototyping) |
| **Adapt** | **Adapt design** to screens, social media sizes or a print product; see [Adapt and mockups](./adapt-and-mockups) |
| **System** | **Build design system** and component sets; see [Design system](./design-system) |
| **Export** | Export settings and the export preview; see [Import and export](./import-export) |
| **Dev** | **Inspect**, **Code** and **Lint** views; see [Dev Mode](./dev-mode) |
| **Stories** | User stories and epics of the selected layer; see [User stories](./user-stories) |
| **AI** | The AI chat (<kbd>⌘</kbd><kbd>J</kbd>); see [AI, MCP and CLI](./ai-mcp-cli) |

## How to use it

1. Select a layer, or nothing to see the page settings such as the canvas background.
2. Pick a tab. The panel remembers the last tab you chose.
3. Type a value, drag a number field's label to scrub it, or click a swatch to open the colour picker.
4. Click the variable icon next to a field to bind it to a variable.

## Reorder sections and tabs

Arrange the panels in the order you work in. The order is kept for you and follows into every open window.

- Drag a section of the Properties panel by its grip to move it up or down within its tab, or focus it and press <kbd>Alt</kbd><kbd>↑</kbd> / <kbd>Alt</kbd><kbd>↓</kbd>.
- Drag a tab of the Properties panel or the sidebar to another place in its row, or focus it and press <kbd>Alt</kbd><kbd>←</kbd> / <kbd>Alt</kbd><kbd>→</kbd>. The arrows follow the reading direction, so in Arabic <kbd>Alt</kbd><kbd>←</kbd> moves a tab later.
- The sidebar's **Pages** and **Layers** lists can be dragged into another order the same way.
- Right-click a tab row and choose **Reset panel order** to put every panel back in its default order.

## Tips

- With several layers selected, values that differ read **Mixed**; typing a value sets it on all of them.
- Lint errors tint the **Dev** icon, so you can see problems without opening the tab.
