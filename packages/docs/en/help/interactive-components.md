---
title: Interactive components and the live kit
description: Make components behave like real controls, switch their states with Change to, preview them live on the canvas, and insert ready controls from the interactive kit.
layout: help
help:
  category: prototype
  order: 2
  keywords: [interactive components, behaviours, live components, kit, interactive kit, change to, variants, states, preview, switch, slider, tabs, text field, date picker, hijri, combobox, modal, component, instance]
  related: [prototyping, variables, design-system]
---

# Interactive components and the live kit

## Components and variants

- <kbd>⌥</kbd><kbd>⌘</kbd><kbd>K</kbd> makes the selection a component; <kbd>⇧</kbd><kbd>⌘</kbd><kbd>K</kbd> combines components into a component set with variants such as `State=Hover`.
- Instances keep overrides of text, colours and visibility; <kbd>⌥</kbd><kbd>⌘</kbd><kbd>B</kbd> detaches one.
- Text, boolean, instance-swap and slot properties let each instance change parts of the component.

## Make a component interactive

1. Select a component set whose variants are the states, for example `State=Off` and `State=On`.
2. Add a **Change to** interaction in the **Prototype** tab to switch to another variant on click or hover.
3. Or choose **Add behaviour** in the Design tab and pick one such as Switch, Slider, Tabs or Text field, so it works like a real control.
4. Press <kbd>⌥</kbd><kbd>⌘</kbd><kbd>Enter</kbd> (**View → Preview**) to try it live on the canvas, or play it in the prototype player.

## Insert ready controls from the interactive kit

1. Open **Prototype → Interactive kit**.
2. Choose **Right to left** and **Hijri calendar** if you need them.
3. Click **Insert …** for a control: Button, Text input, Text area, Search, Number stepper, Select, Menu, Combobox, Multi-select, Tabs, Accordion, Modal dialog, Bottom sheet, Popover, Tooltip, Toast, Toggle switch, Checkbox, Radio group, Slider, Range slider, Date and date range pickers, Time picker, File upload, Stepper, Pagination, Carousel, Progress bar, Spinner, Rating stars and more.

Each control's states are variants of one component, so you can restyle them like any component. AI and MCP can author these controls too.

## Tips

- Instances that switch variants while running keep their own text and property values.
