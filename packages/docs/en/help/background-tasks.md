---
title: Background tasks and progress
description: Long jobs such as building a design system, opening a large file or exporting many frames run as tasks with progress while you keep working, and can be cancelled.
layout: help
help:
  category: files
  order: 3
  keywords: [tasks, background tasks, progress, cancel, long running, slow, export progress, opening file, build design system, tab bar]
  related: [design-system, import-export, troubleshooting]
---

# Background tasks and progress

::: info Coming with the Tasks update
This feature is on the `feat/background-tasks` branch and arrives with the next update. Until then, long jobs run in the foreground.
:::

Long jobs run as **tasks**: they report their progress step by step and you can keep editing while they run.

## Which jobs run as tasks

- **Build design system**: reading the design, creating variables, linking layers, writing the documentation page, text styles and component sets, and drawing the interactive kit.
- **Opening a document** that takes more than a moment: reading the file, decoding, placing layers, loading fonts, laying out and drawing.
- **Exports**: one step per file, with a pause between files.

## Follow and cancel a task

1. Click the **Tasks** indicator in the tab bar. It shows how many are running.
2. Each task shows its current step and progress, and **Running**, **Done**, **Failed** or **Cancelled**.
3. Click **Cancel** to stop a task. A cancelled build takes its changes back, so nothing is changed.
4. **Clear finished** removes completed tasks from the list.

## Tips

- Your own edits during a build keep their own undo steps; undo takes the whole build back in one step.
