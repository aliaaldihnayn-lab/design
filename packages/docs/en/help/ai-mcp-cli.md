---
title: AI chat, MCP server and CLI
description: Use the built-in AI chat with your own model, connect coding agents through the MCP server, and inspect or export files from the command line.
layout: help
help:
  category: ai
  order: 1
  keywords: [ai, chat, assistant, ai chat, model, api key, provider, openai, anthropic, claude, gemini, deepseek, openrouter, mcp, mcp server, coding agent, claude code, cursor, codex, cli, command line, lawha, eval, skills, tool access, webmcp]
  related: [settings, user-stories, dev-mode, plugins]
---

# AI chat, MCP server and CLI

## AI chat

1. Press <kbd>⌘</kbd><kbd>J</kbd> (or open the **AI** tab).
2. The first time, guided setup asks what you use: a coding agent such as Claude Code, Codex, Gemini CLI or Pi in the desktop app, an API account, or the AI your Lawha Cloud plan includes.
3. Describe what you want: "Make a login screen in Arabic", "Turn these colours into variables", "Check contrast on this page". The AI uses more than 100 editing tools, shows each step, checks its own result and can be undone.
4. Type `@` to mention a layer, page or skill, and `/` at the start of a message to run a skill.

Configure models in **Settings → Models**: add a provider (OpenRouter, Anthropic, OpenAI, Google and any compatible endpoint), its key and model, and assign it to **Design agent** and other roles. **Settings → Tool access** chooses which tools the AI may use, and **Settings → Skills** adds skills.

AI can also work with documents, rooms, version history, user stories, Jira issues, missing fonts (`list_missing_fonts`, `replace_font`), layer search (`find_layers`), layer order (`reorder_nodes`), device mockups and print products.

## MCP server for coding agents

The MCP server lets Claude Code, Cursor, Windsurf or any MCP client read and edit the open design. Enable it in **Settings → MCP**, then add Lawha to your agent's MCP configuration. It offers the same tools as the chat, over stdio or HTTP.

## Command line (CLI)

```sh
lawha tree design.fig            # the layer tree
lawha find design.fig --type TEXT
lawha export design.fig -f png
lawha analyze colors design.fig
lawha eval design.fig -c "..."   # run Figma Plugin API code
```

When the desktop app is running, leave out the file to work on the open document. Every command supports `--json`. Run `bun lawha --help` for the full list.

## Tips

- Edits made by AI are undoable like your own.
- API keys stay in the system credential store (desktop) or encrypted in the browser.
