---
name: ARCHITECTURE
description: Record useful, durable knowledge about the system's structure, major components, responsibilities, and important dependencies or data flows. Keep the current implementation distinct from confirmed decisions or intended direction. Update this document whenever there is useful information to preserve, whether or not implementation work has occurred.
---

## Product direction

Auto UI is a general-purpose Chrome sidebar extension for authoring and running customizable browser automations. ServiceNow is a key use case, not a restriction. The user wants visual element picking, interchangeable visual and script workflows, custom logic, and Excel-based comparisons.

## Current implementation (v0.1)

- `ui/` is the React/TypeScript/Vite application. `pnpm build` compiles the UI and uses esbuild to bundle standalone extension scripts into `ui/dist/`. The Manifest V3 side panel loads `index.html`, with a service worker configuring the toolbar action.
- `ui/src/engine/`: shared typed workflow steps, validated YAML parser/serializer, restricted expression interpreter (jsep AST, no arbitrary JavaScript), and sequential workflow executor. Supports nested conditions and loops, variables, custom let/set/return scripts, assertions and confirmations.
- `ui/src/extension/`: optional site permissions, active-tab messaging, isolated content-script injection, element highlighting and capture, candidate locator resolution, page/frame checks, navigation and DOM interactions. Targets stay bound to their captured origin and URL pathname. Open shadow roots and accessible frames can be searched. Restricted pages, inaccessible frames, ambiguous selectors and unsupported control types fail rather than guessing.
- `ui/src/features/`: visual workflow editor, YAML script editor, reusable element repository, spreadsheet data manager, and session execution controls/logs/variables. The run controller operates while the side panel is open.
- `ui/src/storage/`: validated workspace persistence via Chrome local storage, with JSON backup/restore and localStorage for standalone UI preview. Imported dataset contents and run logs are session-only.
- `ui/src/components/ui/`: complete local Softsurface UI registry installed from `D:/templates/softsurface/packages/cli`. Use Softsurface Dropdown, not native Select, for extension choice controls. React Icons supplies application icons. Softsurface's registry-generated code stays editable but is not a runtime package.
- Spreadsheet handling uses Papa Parse for CSV and lazy-loaded ExcelJS for XLSX. Header names become record properties. First worksheet/row, 20 MB, 10,000 data rows and 200 columns are the initial import limits.

## Boundaries

No backend, live AI connection, automatic action recorder, arbitrary JavaScript execution, or specialized ServiceNow adapter. The editor uses nested visual blocks and a YAML text editor rather than React Flow or Monaco for this first iteration. Browser operations use DOM events. The user explicitly prefers debugger-free keyboard automation without Chrome's debugging banner. Press key focuses the captured element, dispatches synthetic keyboard events and emulates uncancelled default behavior through standard DOM APIs: form submission, button activation, sequential focus within a document or shadow root, text editing and native select navigation. Clipboard shortcuts, browser-level shortcuts, trusted-event-only handlers, cross-frame sequential focus, and complex custom controls are not guaranteed. Actual site compatibility, native permission prompts, and ServiceNow behavior require real-site testing. Only run authorized workflows against approved sites.
