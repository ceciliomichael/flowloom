---
name: DESIGN
description: Record useful, durable knowledge about the product and its design, including user workflows, interface conventions, and meaningful design decisions. Distinguish the implemented experience from confirmed decisions or intended direction. Update this document whenever there is useful information to preserve, whether or not implementation work has occurred.
---

## Styling convention

Use plain CSS with shared design values and CSS Modules for component-specific layout. Softsurface UI is the primary UI system and React Icons supplies application icons. The user explicitly requested all Softsurface components be installed and the Softsurface Dropdown component be used for choice controls instead of native Select. The full registry is copied into `ui/src/components/ui/`; the shared globals/tokens are imported from `ui/src/index.css`. Keep the library source separate from application-specific layout CSS.

Prefer medium (36px) input and dropdown controls in capture and action configuration forms. The installed Softsurface Input uses the registry's shared native typography and font-metric padding adjustment. Auto UI's global stylesheet allows an extra 4px of line height for single-line native editors, reducing their vertical padding by 2px on each side to retain control height and avoid clipping descenders. Synchronize the full registry when upgrading components so shared typography, field variants and component APIs stay consistent; keep application-specific adjustments outside the copied registry.

## Current interface (v0.2)

- Compact Chrome side panel with a website indicator, light/dark theme, and five views: Workflows, Elements, Data, Schedules, Run log.
- Workflows: create/select/name/delete, save, JSON backup/restore, run/stop, pick element. Switch between an editable sequence of nested visual blocks (reorder, duplicate, delete, branches, loop bodies) and a synchronized YAML script. Invalid scripts show errors and cannot be run until fixed.
- Element picker: hover to highlight, click to capture without intentionally activating the underlying control, then confirm a display name, reusable ID, and optional initial action. Configure the action's values, read mode/output variable, or timeout directly in the capture modal using the same action fields as the visual builder. Saving adds the configured step; choosing Save element only adds no workflow action. Escape cancels. Captured locators can be inspected, renamed, reused and removed.
- Data manager: import local XLSX/CSV, preview worksheets and records, add Load dataset or Open workbook. Files persist locally across panel/browser restarts; uploading the same filename replaces its snapshot. Physical worksheet actions use Excel coordinates; ordinary dataset actions use header records. Excel-cell value source uses an opened workbook alias, optional worksheet, column and physical row or loop variable. Workbook writes affect a per-run copy that can be exported; original files are untouched.
- Schedules: choose a saved workflow, frequency, local start date/time, starting website and whether to close the dedicated tab. Enable/disable, edit/delete, view next execution and latest status. Unattended runs open a new inactive tab, use existing login sessions, skip overlap and reject confirmation steps.
- Execution: background runner supports pause/resume, step, stop, current action, logs and variables. Run history keeps recent manual/scheduled results after panel closure. Pause/stop take effect at action boundaries; completed writes cannot be undone. Interrupted runs are not automatically replayed.
- Documentation: project `docs/index.md` links the complete script language, action categories, Excel examples, scheduling and AI-agent authoring guide.

## Next iteration

Validate the native Chrome sidebar and permission prompts on real websites, especially ServiceNow forms and frames. Improve selector disambiguation, action recording, and editing based on actual testing rather than adding unrequested abstractions.
