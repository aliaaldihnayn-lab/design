---
title: Import and export every format
description: Open Figma, Pencil, Photoshop, Illustrator, PDF, PowerPoint, draw.io, Mermaid, SVG, HTML and images, and export PNG, JPG, WebP, SVG, PDF, PDF/X, PPTX, PSD, HTML, JSX, Tailwind, design tokens and more.
layout: help
help:
  category: files
  order: 1
  keywords: [import, export, open, save, fig, figma, pen, psd, photoshop, ai, illustrator, pdf, pptx, powerpoint, drawio, mermaid, svg, html, css, tailwind, jsx, png, jpg, webp, design tokens, handoff, copy paste, figma clipboard, copy as png, save as, save in place, save to original file, keep fig copy, save_document_as]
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

- <kbd>⌘</kbd><kbd>S</kbd> saves the document, <kbd>⇧</kbd><kbd>⌘</kbd><kbd>S</kbd> opens **Save as** and **File → Save To…** saves to a storage provider.
- In browsers without the local file API, saving downloads the file instead of saving it in place.
- **File → Autosave** keeps a local file saved as you work.

## Save as another format

**File → Save as…** (<kbd>⇧</kbd><kbd>⌘</kbd><kbd>S</kbd>, <kbd>Shift</kbd><kbd>Ctrl</kbd><kbd>S</kbd> on Windows and Linux) lists every format Lawha writes. Pick a format and the file name's extension follows it.

- **Keep editing in the file**: `.fig`, Pencil `.pen` and draw.io open again as this document, and **Save** writes to that file from then on.
- **Save a copy**: PDF, PDF/X, Illustrator, SVG, PNG, JPG, WebP, Photoshop, PowerPoint, HTML, JSX, Tailwind JSX and the Claude Code handoff save a copy, and the document keeps saving where it did.
- Under each format, **What this format can't keep** lists what is lost, such as other pages, prototype links, instances or variables. Tick **Also save a .fig file, so nothing is lost** to keep a full copy beside it.
- Each document remembers the format it was last saved as.
- AI and MCP save the same way with the `save_document_as` tool.

## Save back to the original file

A document opened from a Photoshop, Illustrator, PDF, PowerPoint, `.pen` or draw.io file saves back to that file in its own format.

1. Press <kbd>⌘</kbd><kbd>S</kbd>. The first time, Lawha says what the format can't hold.
2. Choose **Save to the original file**, and tick **Also keep a .fig copy next to it** if you want a full copy.
3. Tick **Don't ask again** for that format to skip the question next time.

If the browser won't let Lawha write to the file, or Lawha only reads that format, **Save as** opens so you can choose where and how to save.

## Tips

- Export a design for print with bleed and crop marks: see [Print](./print).
- Word documents and Google Docs open in the [document editor](./document-editor).
