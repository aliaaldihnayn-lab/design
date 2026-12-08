---
title: Import and export every format
description: Open Figma, Pencil, Photoshop, Illustrator, PDF, PowerPoint, draw.io, Mermaid, SVG, HTML and images, and export PNG, JPG, WebP, SVG, PDF, PDF/X, PPTX, PSD, HTML, JSX, Tailwind, design tokens and more.
layout: help
help:
  category: files
  order: 1
  keywords: [import, export, open, save, fig, figma, pen, psd, photoshop, ai, illustrator, pdf, pptx, powerpoint, drawio, mermaid, svg, html, css, tailwind, jsx, png, jpg, webp, design tokens, handoff, copy paste, figma clipboard, copy as png]
  related: [print, dev-mode, version-history, document-editor]
---

# Import and export every format

## Open a file

Press <kbd>⌘</kbd><kbd>O</kbd>, choose a file on **Home**, or drag a file onto the window; it opens in a new tab. Images and SVG files dropped on the canvas are placed into the current design.

| Format | Opens as |
| --- | --- |
| Figma `.fig` and FigJam `.jam` | the full document, saved back as `.fig` |
| Pencil `.pen` | an editable design |
| Photoshop `.psd`, `.psb` | editable layers, with layer styles, shape and fill layers |
| PDF and Illustrator `.ai` | editable layers with their text, colours and fonts |
| PowerPoint `.pptx` | slides as editable frames |
| draw.io `.drawio`, `.dio` (and PNG/SVG that embed a diagram) | shapes and connectors |
| Mermaid `.mmd` | a laid-out diagram |
| SVG, PNG, JPG, WebP | vectors or image layers |

To turn HTML into layers, open **Dev → Code**, choose **HTML** as the code source and paste HTML with its CSS or compiled Tailwind CSS; the layers follow what you write.

## Copy and paste with Figma

Select layers in Figma, copy, switch to Lawha and paste. Fills, strokes, auto layout, text, effects, corner radii and vector networks are kept. It works the other way too.

## Export the selection

1. Select layers and open the **Export** tab, or press <kbd>⇧</kbd><kbd>⌘</kbd><kbd>E</kbd>.
2. Pick a format and scale (0.5× to 4×). Add several settings to export several sizes at once. The preview shows the result.
3. Or use **File → Export Selection**: PNG, JPG, WebP, SVG, PPTX, **PDF/X (CMYK)**, draw.io or `.fig`.

Other formats available from the Export tab, the Code tab and the AI tools: PDF, PSD, HTML, JSX and Tailwind JSX, design tokens, user stories as Markdown or CSV, and a **Code handoff (Claude Code)** package with a pixel verifier that checks the built screens against the design.

## Copy as

Right-click and choose **Copy/Paste as** to copy the selection as text, SVG, PNG or JSX.

## Save

- <kbd>⌘</kbd><kbd>S</kbd> saves the document, <kbd>⇧</kbd><kbd>⌘</kbd><kbd>S</kbd> saves a copy elsewhere and **File → Save To…** saves to a storage provider.
- In browsers without the local file API, saving downloads the file instead of saving it in place.
- **File → Autosave** keeps a local file saved as you work.

## Tips

- Export a design for print with bleed and crop marks: see [Print](./print).
- Word documents and Google Docs open in the [document editor](./document-editor).
