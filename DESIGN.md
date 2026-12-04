---
name: DESIGN
description: Record useful, durable knowledge about the product and its design, including user workflows, interface conventions, and meaningful design decisions. Distinguish the implemented experience from confirmed decisions or intended direction. Update this document whenever there is useful information to preserve, whether or not implementation work has occurred.
---

## Styling convention

Use plain CSS with shared design values and CSS Modules for component-specific layout. Softsurface UI is the primary UI system and React Icons supplies application icons. The user explicitly requested all Softsurface components be installed and the Softsurface Dropdown component be used for choice controls instead of native Select. The full registry is copied into `ui/src/components/ui/`; the shared globals/tokens are imported from `ui/src/index.css`. Keep the library source separate from application-specific layout CSS.

## Current interface (v0.1)

- Compact Chrome side panel with a website indicator, light/dark theme, and four views: Workflows, Elements, Data, Run log.
- Workflows: create/select/name/delete, save, JSON backup/restore, run/stop, pick element. Switch between an editable sequence of nested visual blocks (reorder, duplicate, delete, branches, loop bodies) and a synchronized YAML script. Invalid scripts show errors and cannot be run until fixed.
- Element picker: hover to highlight, click to capture without intentionally activating the underlying control, then confirm a display name, reusable ID, and optional initial action. Configure the action's values, read mode/output variable, or timeout directly in the capture modal using the same action fields as the visual builder. Saving adds the configured step; choosing Save element only adds no workflow action. Escape cancels. Captured locators can be inspected, renamed, reused and removed.
- Data manager: import local XLSX/CSV, preview columns/rows, add a load-dataset step. Data remains in memory for the session.
- Execution: pause/resume, step, stop, inspect current action, logs and variables. Pause/stop take effect at action boundaries; completed writes cannot be undone.

## Next iteration

Validate the native Chrome sidebar and permission prompts on real websites, especially ServiceNow forms and frames. Improve selector disambiguation, action recording, and editing based on actual testing rather than adding unrequested abstractions.
