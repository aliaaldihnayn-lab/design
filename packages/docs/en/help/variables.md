---
title: Variables, modes and conditions
description: Create colour, number, text and boolean variables in collections with modes such as Light and Dark, bind them to layers, use formulas, and drive prototypes with Set variable and conditions.
layout: help
help:
  category: prototype
  order: 3
  keywords: [variables, tokens, design tokens, modes, light, dark, theme, collection, bind, formula, conditions, conditional, set variable, if, boolean, number, string, color]
  related: [design-system, prototyping, dev-mode]
---

# Variables, modes and conditions

Variables hold reusable values such as colours, spacing and text. Change a variable and every layer bound to it updates.

## Create variables

1. Open **View → Variables…**, or search "Variables" in the command palette.
2. Create a collection, then add colour, number, text or true/false variables.
3. Add modes, such as **Light** and **Dark**, and give each variable a value per mode.
4. A number field also takes a formula, such as `space/base * 4` or `if(compact, 8, 16)`.

## Bind a variable to a layer

1. Select a layer.
2. Next to a fill, stroke, corner radius, spacing or text field in **Design**, click the variable icon and pick a variable.
3. To show a layer in another mode, choose it under **Mode** in the Design tab.

## Conditions in prototypes

1. In the **Prototype** tab add an interaction with the action **Set variable**, pick the **Variable** and the **Value**, or **Toggle** a true/false variable.
2. For logic, choose **Conditional**: **If** a variable **equals**, **does not equal**, **is greater than**, **is at least**, **is less than**, **is at most**, **is true** or **is false**, **Then** run actions, **Otherwise** run others.
3. Under **Variable bindings**, set what **Text shows** and when a layer is **Visible while** a condition holds.

## Tips

- **Build design system** creates variables from the colours, type, spacing and radii already in use; see [Design system](./design-system).
- Variables export as design tokens and CSS custom properties.
