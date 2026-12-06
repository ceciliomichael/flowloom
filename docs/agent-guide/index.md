# AI-agent workflow authoring guide

[Documentation index](../index.md)

Read the documentation index and relevant action references before generating Flowloom YAML. Treat the parser, action types, interpreter and expression evaluator as the source of truth. Flowloom is a restricted workflow DSL, not JavaScript, Playwright or browser console code.

## Inputs to request or obtain from the user

1. Workflow purpose and desired result.
2. Exact uploaded Excel/CSV filename and whether row 1 contains headers.
3. Worksheet name and column letters/numbers/headers; start/end row or last populated row.
4. Actual saved captured element IDs and website URL. The user can copy IDs in Elements. Do not invent selectors or use display names as IDs.
5. Search result handling, blank rows, comparison rules, expected error behavior and output filename.
6. For scheduled workflows, frequency, first local date/time, starting website and whether to close the dedicated tab.

If a nonessential input is missing, provide a clearly labeled placeholder instead of pretending it is real. Ask only for details needed to produce a safe runnable workflow. Never embed credentials, tokens, personal spreadsheet contents or secrets in examples unnecessarily.

## Choose a data model

- Header-based simple processing: `import` -> `foreach` with source `column(rows, "UserPrincipalName")` -> browser actions. Use item `upn` directly as `value: =upn`.
- Need multiple columns from each record: `foreach` source `rows`, item `row`, access `row.Header`.
- Exact Excel coordinates, sheets or updating original layout: `open_workbook` -> `select_sheet` -> `foreach_row` -> `cell(...)` -> `write_cell` -> `export_workbook`.
- Do not confuse zero-based record-array indices with one-based physical row numbers. For a file without headers, use workbook coordinates starting at row 1.
- Prefer structured conditions for straightforward comparisons so the workflow is editable without coding in Visual mode. For a website guard, use `condition: {source: domain, operator: equals, right: example.com}`, an empty TRUE branch, and Navigate in FALSE. Common actions belong after the conditional. Use an expression string only for advanced comparisons. Captured IDs are unnecessary for tab-level and focused keyboard actions.

## Prompt template

> Generate a valid Flowloom YAML workflow using the documentation in docs/index.md. Workbook: Users.xlsx. Sheet: Users. UPN column: A. Start at row 2 and continue to the last row. Browser start URL: [actual URL]. Captured IDs: search_field, result_user. Fill each UPN, press Enter, wait for a result, read it, write the result in column C of the same row, and export Users-result.xlsx. Skip blank UPNs. Do not use arbitrary JavaScript or unrecognized action names.

## Response requirements

Return complete YAML with `name` and `steps`, not a code fragment unless the user requests one. Use exact action names/fields from the action docs, quote expressions when necessary, and explain where the user should replace placeholders. Put all per-row actions in the loop body. For browser writes, use the provided exact target IDs; if required IDs are missing, call this out. When results are asynchronous, explain how to identify an appropriate ready/result element. Use `confirm` only in manual workflows. Do not claim a schedule can be defined in YAML: schedules are configured separately in the UI.

Validation for agents with project access: parse the script with `parseWorkflow` from `ui/src/engine/parser.ts` and use unit tests where useful. A syntactically valid workflow is not proof it works on the real website. Verify real locators, permissions, auth sessions, and workbook schema before any live write.
