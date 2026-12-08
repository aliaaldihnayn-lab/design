---
title: Troubleshooting
description: Fixes for missing fonts, layers you cannot see, shortcuts that do nothing, room links that do not open, and files that will not save.
layout: help
help:
  category: app
  order: 2
  keywords: [problem, issue, not working, bug, missing font, layer not visible, hidden layer, invisible, shortcut not working, room link, invite link, cannot save, slow, crash, recover, help]
  related: [fonts, layers-panel, shortcuts, collaboration]
---

# Troubleshooting

## Text looks wrong or a font is missing

1. Look for the font notice above the canvas and choose **Show font issues**.
2. Choose **Retry fonts** if you were offline or just changed **Settings → Fonts**.
3. In the browser, allow **Local fonts** so Lawha can use fonts installed on your computer.
4. Use **Replace fonts…** to pick another family for the whole document.

A commercial font such as Helvetica Neue or DIN Next Arabic is drawn with an open stand-in; the file keeps its name. See [Fonts](./fonts).

## A layer is not visible

- In the Layers panel, check the eye icon: hidden layers stay in the tree. Filter by **State → Hidden** to find them all.
- Check that the layer is not outside a frame that clips its content, or under another layer; reorder it with <kbd>⌘</kbd><kbd>]</kbd>.
- Check its opacity and fill in the Design tab; the digit keys set opacity, so a stray <kbd>0</kbd> sets 100% and <kbd>1</kbd> sets 10%.
- Press <kbd>⇧</kbd><kbd>2</kbd> to zoom to the selection, in case it is far away on the page.

## A keyboard shortcut does nothing

- Click the canvas first: while a text field or a menu has focus, shortcuts are not sent to the canvas.
- If you are editing text, press <kbd>Esc</kbd> first; single-letter keys type text there.
- Shortcuts follow key positions, so on an Arabic layout press the key in the same place as the English letter; see [Keyboard shortcuts](./shortcuts).
- On an instance's own layers, arrange commands explain why the layer stays in place and offer **Go to main component** or **Detach instance**.

## A room or invitation link does not open

- Room links look like `/rooms/…`. Open them in the browser or the desktop app while connected to the internet.
- **Waiting for someone who has this file**: peer-to-peer rooms are not stored on a server. The file lives on the devices of the people who have been in the room, so it opens only while one of them is online. Ask the person who shared the link to open it.
- Check that the link is complete; **Paste room link or ID** says when it is not a room link.
- Peer-to-peer rooms need a connection to the service that introduces peers; if it cannot be reached after about 20 seconds, the room says so.
- Lawha Cloud rooms and invitations need you to sign in to the same Cloud server that sent them.

## A file does not save

- In Safari and Firefox the browser cannot save in place, so **Save** downloads a copy instead.
- Unsaved work is kept for recovery on this device; when Lawha offers **Recover unsaved work**, choose **Restore**.

## Still stuck?

Ask the Help Center's **Ask AI**, or send a report from **File → Diagnostics…**.
