# Flowloom documentation

Reference for Flowloom v0.3 workflow authors, maintainers and AI agents. Start here rather than assuming Flowloom accepts JavaScript, Playwright or Selenium scripts.

## Start here

- [Getting started](getting-started/index.md): capture elements, upload files, build and run workflows.
- [Scripting syntax](scripting/syntax.md): YAML, actions, variables and visual-editor synchronization.
- [Expressions and built-in functions](scripting/expressions.md): complete expression-language reference.

## Action reference

- [Browser actions](scripting/actions/browser.md): navigation/history, mouse, forms, focused keyboard, extraction, waits and delays.
- [Logic and control](scripting/actions/logic.md): no-code conditions, variables, loops, flow control and custom scripts.
- [Dataset actions](scripting/actions/data.md): import and export records.
- [Spreadsheet actions](scripting/actions/spreadsheet.md): workbooks, worksheets, physical rows and cells, writes, exports.

## Automation

- [Scheduling and background execution](scheduling/index.md)
- [Copy-ready workflow examples](examples/index.md)
- [AI-agent workflow authoring guide](agent-guide/index.md)

## Source of truth

The implementation is authoritative: `ui/src/engine/types.ts` defines action fields; `parser.ts` validates YAML; `interpreter.ts` executes actions; `expressions.ts` defines allowed functions; `spreadsheet.ts` implements physical workbook operations. These are relative to `ui/src/engine/`.

Use the real saved filename, exact worksheet/header names and captured element IDs supplied by the user. Never invent IDs or claim a generated workflow was executed without actually testing it.
