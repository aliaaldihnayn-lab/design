---
title: User stories, epics and Jira
description: Write user stories and epics on layers, pin them on the canvas, draft them with AI, export them as Markdown or CSV, and keep them in sync with Jira issues.
layout: help
help:
  category: team
  order: 2
  keywords: [user stories, stories, epics, acceptance criteria, given when then, jira, jira cloud, atlassian, issues, sync, export markdown, csv, product, requirements, backlog]
  related: [properties-panel, ai-mcp-cli, collaboration]
---

# User stories, epics and Jira

## Write a story for a layer

1. Select a frame or element and open the **Stories** tab.
2. Choose **Add story** and fill in **As a** (role), **I want** (what they want to do) and **so that** (why it matters).
3. Add **Acceptance criteria** as **Given / When / Then**, describe the **Behaviour**, list the **States covered**, and set **Priority** (Highest to Lowest) and **Status** (Draft, Ready, In progress, In review, Done).
4. Put stories into an **Epic**. **Epics on this page** lists them; **Add epic** creates one.

Turn on **Show stories on canvas** (or **View → User Stories**) to pin them next to their layers.

## Draft stories with AI

Right-click a frame and choose **Draft user stories for this frame**. Keep the drafted stories you want, edit them, then **Save stories**. Drafting needs an AI model for Fast tasks or the Design agent.

## Export

Choose **Export as Markdown** or **Export as CSV**. JSX export also writes stories out.

## Jira

1. Open **Settings → Jira** and connect your Jira Cloud site with your Atlassian email and an **API token**, or **Connect with Atlassian** through a Lawha Cloud server.
2. In the Stories tab, **Choose a project** and turn on **Create and update in Jira**.
3. **Send to Jira** creates and updates issues; **Refresh status** reads their status back. Each story links to its issue (**Open … in Jira**) and shows who it is assigned to.

In the browser, Jira is reached through Lawha Cloud; the desktop app connects directly. The API token is kept in the system credential store or on your Cloud server, never in documents.

## Tips

- A duplicated or pasted layer gets its own stories without the original's Jira issues.
- Filter the Layers panel by **State → Has user stories** to find every layer with stories.
