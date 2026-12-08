---
title: Dev Mode - Inspect, Code and Lint
description: Inspect sizes, colours and typography, get code as CSS, SwiftUI, Jetpack Compose, HTML, Vue, React, Tailwind or Design JSX, and lint designs for contrast, touch targets and unbound values.
layout: help
help:
  category: system
  order: 2
  keywords: [dev mode, developer, inspect, code, css, swiftui, compose, jetpack compose, html, react, vue, tailwind, jsx, design jsx, lint, accessibility, contrast, wcag, touch target, handoff, export code]
  related: [design-system, ai-mcp-cli, import-export]
---

# Dev Mode - Inspect, Code and Lint

Open the **Dev** tab of the Properties panel. It has three views.

## Inspect

Select a layer to see its size, min/max, auto layout, corner radius, colours, gradients and typography, with its code as CSS, SwiftUI and Jetpack Compose. **Copy code** copies it.

## Code

1. Select layers and open **Code**.
2. Choose the **Code source**: **Design JSX**, **HTML**, **Vue** or **React**, and the **Styling**: **CSS** or **Tailwind**.
3. Design JSX is live in both directions: edit the code and the layers change; change the layers and the code is patched. The element around the cursor outlines its layer on the canvas.
4. With nothing selected, write Design JSX to add new layers to the page.

## Lint

1. Open **Lint** and choose the **Scope**: **Page**, **Selection** or **Document**, and a rule set: **Recommended**, **Strict** or **Accessibility**.
2. Issues are grouped as **Errors**, **Warnings** and **Suggestions** and marked on the canvas: low text contrast (below WCAG AA 4.5:1), small touch targets, small text, off-scale spacing and corner radius, unbound colours and text styles, default layer names, missing auto layout, hidden layers and deep nesting.
3. Click an issue to review it, then use its fix, such as **Bind to …** a variable, **Round to whole pixels** or **Fix all**. **Turn off rule** hides a rule you do not want.

## Tips

- Errors tint the Dev tab's icon.
- **File → Export Selection** and the Export tab also export HTML and JSX; a Claude Code handoff package exports a design with a pixel verifier. See [Import and export](./import-export).
