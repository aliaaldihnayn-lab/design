---
title: Print - PDF/X, CMYK, bleed and die-lines
description: Make press-ready files - print products with real sizes, bleed, safe area and die-lines, and CMYK PDF/X export with crop marks and spot inks.
layout: help
help:
  category: print
  order: 2
  keywords: [print, press, pdf, pdf/x, pdfx, cmyk, bleed, crop marks, die-line, dieline, die cut, cutcontour, spot color, safe area, business card, flyer, poster, brochure, roll-up, envelope, box, fogra, icc]
  related: [publisher, adapt-and-mockups, import-export]
---

# Print

## Start from a print product

1. Select a design frame and open the **Adapt** tab.
2. Under **Print product**, pick one of 23 products: business cards (Gulf 90×50 mm, Europe 85×55 mm, US 3.5×2 in, rounded), flyers A6–A4 and DL, posters A3–A1 and 50×70 cm, bi-fold and tri-fold brochures, a folded card, a door hanger, stickers, a letterhead, a DL envelope, a presentation folder, a tuck end box and an 85×200 cm roll-up.
3. Choose **Convert to die-cut**. You get a print-ready sheet with bleed, safe area, cut and fold lines.

The die-line is on its own locked layer: the cut path is a magenta spot ink named **CutContour**, folds are dashed cyan and the safe area is dashed green. Keep text inside the safe area and extend backgrounds to the bleed.

## Export a press-ready PDF

1. Select the frames (or pages) to print.
2. Choose **File → Export Selection → PDF/X (CMYK)**.
3. The file is converted to CMYK for the FOGRA39 (ISO coated) press condition, with 3 mm bleed and crop marks unless the template has its own bleed. It is PDF/X-1a, so transparency is flattened into 300 ppi images; die-line inks print as spot colours.
4. If something could not be done exactly, a note says so, for example a font that is not embedded, colours that are still RGB, or artwork that already includes its bleed.

## Tips

- Outline text (**Object → Outline text**) if your printer asks for no live fonts.
- Use 300 ppi images for print; low-resolution images print blurry.
- For multi-page publications with master pages and page numbers, see [Publisher](./publisher).
