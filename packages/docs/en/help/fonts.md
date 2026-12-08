---
title: Fonts, downloads and missing fonts
description: How Lawha finds a document's fonts, downloads missing ones, draws commercial fonts with open stand-ins, and replaces missing fonts across the document.
layout: help
help:
  category: text
  order: 2
  keywords: [font, fonts, missing font, substitute, stand-in, download font, google fonts, local fonts, font status, replace font, font provider, fallback, helvetica, din next arabic]
  related: [text-arabic, troubleshooting, layers-panel]
---

# Fonts, downloads and missing fonts

## How Lawha finds a font

Lawha matches the font a document names however it is spelled: by PostScript name, with or without spaces, with **LT**, **Std** or **Pro** suffixes, or by its Arabic name. If no installed font has the face, it is downloaded from an enabled online provider that lists it under another spelling.

Commercial families that no free source serves, such as Helvetica Neue, Futura, Avenir and DIN Next Arabic, are drawn with an open stand-in. The document keeps the original name, so the file opens correctly on a computer that has the font.

## See how a text layer's font is drawn

1. Select a text layer and open **Design → Typography**.
2. The font status under the family says how it is drawn, for example "Drawn with the installed font", "Downloaded from Google Fonts" or "“Futura” isn’t available from a free source, so it’s drawn with …".
3. From there choose **Choose another font**, **Replace in document…** or **Retry download**.

## Replace missing fonts

1. When fonts are missing, a notice above the canvas says how many faces are unavailable or substituted. Expand it with **Show font issues**.
2. Click **Select layers** to select the affected text, or **Retry fonts** after changing your connection or settings.
3. Choose **Replace fonts…** to open **Missing fonts**. It lists every face on every page that is not drawn in its own typeface, with **Suggested** replacements.
4. Pick a replacement and click **Replace**. The family changes on every page in one undo step.

## Font settings

Open **Settings → Fonts** (or the gear next to the font family):

- **Local fonts**: allow the browser to use the fonts installed on your computer. Chrome and Edge ask for permission; the desktop app reads system fonts directly.
- **Online fonts**: turn providers such as Google Fonts on or off. Catalogues of some providers are only available in the desktop app.
- **Fallback packs** (desktop): download Arabic and CJK fallbacks before opening files that need them.
- **Downloaded cache** (desktop): see and clear fonts kept on this device.

## Tips

- AI and MCP list and replace missing fonts with `list_missing_fonts` and `replace_font`.
- Filter the Layers panel by **Font → Missing font** to find affected layers on all pages.
