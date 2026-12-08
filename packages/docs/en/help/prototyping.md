---
title: Prototyping
description: Link screens with interactions and transitions, Smart Animate, scrolling and overlays, auto-link Next and Back, and present the prototype full screen.
layout: help
help:
  category: prototype
  order: 1
  keywords: [prototype, prototyping, interaction, trigger, on click, hover, transition, smart animate, dissolve, slide, push, easing, spring, overlay, scroll, scrolling, present, player, flow, auto-link, connection]
  related: [interactive-components, variables, properties-panel]
---

# Prototyping

## Link two screens

1. Select a layer, such as a button, and open the **Prototype** tab.
2. Drag the connection handle onto another screen to link it, or click **Add interaction**.
3. Choose a **Trigger**: **On click**, **While hovering**, **While pressing**, **After delay**, **Key press**, **Mouse enter**, **Mouse leave**, **Mouse down**, **Mouse up**, **On focus**, **On blur** or **On drag**.
4. Choose an **Action**: **Navigate to**, **Back**, **Open overlay**, **Close overlay**, **Scroll to**, **Open link**, **Change to**, **Set variable** or **Conditional**.
5. Choose a **Transition** (**Instant**, **Dissolve**, **Slide in**, **Slide out**, **Push**, **Move in**, **Move out** or **Smart animate**), its **Direction**, **Duration (ms)** and **Easing**, including springs.

Connections are drawn on the canvas; **View → Prototype Connections** shows or hides them. Drag a connection to another screen to relink it, or off the screens to remove it.

## Smart Animate

Use **Smart animate** between two screens whose layers share names. Matching layers animate their position, size, colour and opacity.

## Auto-link screens

Choose **Auto-link screens** to link Next, Back and navigation buttons between your screens in one step.

## Scrolling

Select a frame and set **Scrolling** to **Vertical**, **Horizontal** or **Both directions**. Children set to **Fixed** or **Sticky** under **When scrolling** stay in place.

## Present

Choose **Present prototype** to play it full screen. Use **Restart** to start over and **Close** to leave. If you click somewhere with no interaction, the areas you can click are highlighted.

## Tips

- Prototype variables and conditions let screens remember state, such as a cart count; see [Variables and conditions](./variables).
- Live controls that run in the player are in the [interactive kit](./interactive-components).
