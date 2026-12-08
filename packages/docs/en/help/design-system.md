---
title: Design system in one click
description: Turn the colours, type, spacing and radii a design uses into variables with Light and Dark modes, text styles and component sets, linked to the layers and documented on their own page.
layout: help
help:
  category: system
  order: 1
  keywords: [design system, build design system, tokens, variables, text styles, dark mode, component sets, button, input, badge, styles, libraries, publish library]
  related: [variables, interactive-components, dev-mode]
---

# Design system in one click

## Build it

1. Open the **System** tab.
2. Choose **From this page** or **From the selection**.
3. Click **Build design system**. Lawha turns the colours, type, spacing and radii in use into variables with **Light** and **Dark** modes and text styles, links them to the layers, and documents them with starter components on a **Design System** page.
4. A message says how many tokens were created and layers linked, and how many near-duplicate colours were found; layers with those keep their own colour.

## Add component sets

Choose **Add component sets** to add Button, Input and Badge component sets to the page, bound to the design system's variables when there is one.

## Libraries

**Publish library** publishes this file's components as a fixed revision that other files can use. **Manage libraries** in the **Assets** tab lists libraries and their updates; review an update **Side by side** or as an **Overlay** before applying it.

## Tips

- After building, check **Dev → Lint**: it flags colours that match a variable but are not bound to it, with one-click binding.
- Undo removes the whole build in one step.
