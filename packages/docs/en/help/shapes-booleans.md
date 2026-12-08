---
title: Shapes, frames and boolean operations
description: Draw rectangles, ellipses, lines, polygons, stars, frames and sections, style them, and combine shapes with union, subtract, intersect, exclude and flatten.
layout: help
help:
  category: drawing
  order: 1
  keywords: [shape, rectangle, ellipse, circle, line, polygon, star, frame, section, boolean, union, subtract, intersect, exclude, flatten, fill, stroke, gradient, effects, shadow, blur, corner radius, frame presets, mask]
  related: [pen-and-vectors, shape-builder, distort-paths]
---

# Shapes, frames and boolean operations

## Draw a shape

1. Pick a tool from the toolbar at the bottom: Rectangle <kbd>R</kbd>, Ellipse <kbd>O</kbd>, Line <kbd>L</kbd>, or Polygon and Star from the rectangle's flyout.
2. Drag on the canvas. Hold <kbd>Shift</kbd> for a square, a circle or a line at 0°, 45° or 90°.
3. Style it in **Design**: **Fill** (solid, linear, radial, angular or diamond gradient, image or pattern), **Stroke** (width, inside/center/outside, caps, joins, dashes), **Effects** (drop shadow, inner shadow, layer, background and foreground blur) and corner radius.

## Frames and sections

- Press <kbd>F</kbd> to draw a frame, the container for a screen or a card. With the Frame tool on, the Design panel lists presets for phones, tablets, desktops, paper, print and social media.
- Press <kbd>⇧</kbd><kbd>S</kbd> to draw a section, which takes in the layers it fully covers.
- <kbd>⌥</kbd><kbd>⌘</kbd><kbd>G</kbd> wraps the selection in a frame and <kbd>⇧</kbd><kbd>A</kbd> in an auto layout frame that lays its children out in a row, column or grid.

## Combine shapes (booleans)

1. Select two or more shapes.
2. Choose **Object → Union selection**, **Subtract selection**, **Intersect selection** or **Exclude selection**, or use the boolean buttons at the top of the Design panel.
3. The result stays editable as a boolean group; **Object → Flatten** (<kbd>⌥</kbd><kbd>⇧</kbd><kbd>F</kbd>) turns it into one vector.

| Operation | macOS | Windows / Linux |
| --- | --- | --- |
| Union | <kbd>⌥</kbd><kbd>⇧</kbd><kbd>U</kbd> | <kbd>Alt</kbd><kbd>Shift</kbd><kbd>U</kbd> |
| Subtract | <kbd>⌥</kbd><kbd>⇧</kbd><kbd>S</kbd> | <kbd>Alt</kbd><kbd>Shift</kbd><kbd>S</kbd> |
| Intersect | <kbd>⌥</kbd><kbd>⇧</kbd><kbd>I</kbd> | <kbd>Alt</kbd><kbd>Shift</kbd><kbd>I</kbd> |
| Exclude | <kbd>⌥</kbd><kbd>⇧</kbd><kbd>E</kbd> | <kbd>Alt</kbd><kbd>Shift</kbd><kbd>E</kbd> |

## Masks

Select the shape that should act as the mask together with the layers above it, and choose **Object → Use as Mask** (<kbd>⌥</kbd><kbd>⌘</kbd><kbd>M</kbd>). The bottom layer clips the others.

## Tips

- For freer merging of overlapping regions, use the [Shape Builder](./shape-builder).
- **Object → Insert Icon…** places icons from a large open icon library.
