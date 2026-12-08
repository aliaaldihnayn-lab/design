---
title: Plugins
description: Run Figma plugins with their own interface from the Plugins menu, import a plugin from a folder, and remove it.
layout: help
help:
  category: system
  order: 3
  keywords: [plugins, figma plugin, plugin api, import plugin, manifest, run plugin, remove plugin, scripting]
  related: [ai-mcp-cli, dev-mode]
---

# Plugins

Lawha runs Figma plugins through a Figma Plugin API–compatible interface, with the plugin's own window.

## Install a plugin

1. Get the plugin's folder (with its `manifest.json`), for example from the plugin's source repository.
2. Choose **Plugins → Import Plugin from Folder…** and pick the folder.
3. **… is installed** confirms it.

## Run a plugin

Choose it under **Plugins → Installed Plugins**. Its interface opens over the editor; **Close plugin** closes it. If the plugin fails, **… stopped:** shows the error.

## Remove a plugin

Choose **Plugins → Remove Plugin** and pick the plugin.

## Tips

- Plugins run on the open document and their edits can be undone.
- For scripting without a plugin, use `lawha eval` from the CLI; see [AI, MCP and CLI](./ai-mcp-cli).
