# Spreadsheet actions (physical workbook model)

[Documentation index](../../index.md) · [Dataset actions](data.md)

Use physical workbook operations when you need exact Excel row/column locations, multiple worksheets, cell updates, or a modified copy of an existing XLSX. Upload first. Every run opens an independent working copy of the latest stored snapshot. Writing and appending changes that copy only. Export explicitly; the original snapshot and disk file remain unchanged.

## Coordinate conventions

- Row numbers start at **1**, matching Excel. Row 1 may be data or headers. Use start 2 when row 1 contains headers.
- Columns: `A`, `B`, `AA`, numeric 1, 2, 27 (numbers and numeric strings accepted), or a row-1 header. For unambiguous header lookup, use `header:UserPrincipalName` or `header:A`; otherwise valid column letters take precedence.
- Cell reads preserve number, boolean, string, null. Dates are ISO text. Formula reads use cached results; Flowloom does not recalculate formulas.
- Blank intermediate physical rows are included in reads and For each row. Check null/empty before browser actions.
- `end: null` means last worksheet row at the time the operation begins. End row is inclusive. A loop snapshots its row-number list; appending rows does not extend an already-running loop.
- The first worksheet is selected by Open workbook. Select worksheet changes the active sheet for that alias. A workbook alias is not a variable or filename.
- Limits: 20 MB per import, 10,001 physical rows (10,000 data rows plus a header), 200 columns per sheet. Read/write coordinates are bounded to those limits.

## Complete action schema

Fields marked Value support literal or `=expression` syntax. All other fields are literal strings except body (step array).

| Action | Fields | Result |
|---|---|---|
| `open_workbook` | `dataset`, `workbook` | Open saved file under alias; selects first sheet |
| `select_sheet` | `workbook`, `sheet` | Select worksheet by exact name |
| `read_cell` | `workbook`, `column` (Value), `row` (Value), `into` | Read one cell into variable |
| `read_range` | `workbook`, `range` (Value), `into` | Rectangular A1:C4 range as array of arrays |
| `read_column` | `workbook`, `column` (Value), `start` (Value), `end` (Value), `into` | Array of selected column values |
| `foreach_row` | `workbook`, `start` (Value), `end` (Value), `item`, `body` | Loop over physical row numbers |
| `find_row` | `workbook`, `column` (Value), `value` (Value), `start` (Value), `into` | First strictly equal row number or null |
| `write_cell` | `workbook`, `column` (Value), `row` (Value), `value` (Value) | Write literal resolved value into working copy |
| `append_row` | `workbook`, `value` (Value, nonempty array), optional `into` | Append after last physical row; optional returned row number |
| `export_workbook` | `workbook`, `filename`, `format` | Download XLSX entire working workbook or selected sheet CSV |

For every workbook-related action, `workbook` refers to the alias introduced by Open workbook. You can open multiple files using different aliases. Reopening an existing alias resets its working copy from the saved snapshot.

## Read values directly into browser actions

```yaml
name: Read and search
steps:
  - action: open_workbook
    dataset: Users.xlsx
    workbook: book
  - action: select_sheet
    workbook: book
    sheet: Users
  - action: foreach_row
    workbook: book
    start: 2
    end: null
    item: rowNumber
    body:
      - action: if
        condition: trim(cell("book", "A", rowNumber)) != ""
        then:
          - action: fill
            target: search_field
            value: '=cell("book", "A", rowNumber)'
          - action: press
            target: search_field
            value: Enter
          - action: wait
            target: result_user
            timeout: 15000
          - action: read
            target: result_user
            mode: text
            into: found
          - action: write_cell
            workbook: book
            column: C
            row: =rowNumber
            value: =found
        else: []
  - action: export_workbook
    workbook: book
    filename: Users-result.xlsx
    format: xlsx
```

Alternatively use Read column then a regular For each loop when only UPN values are needed. No clipboard action is necessary.

## Other examples

```yaml
- action: read_cell
  workbook: book
  column: header:UPN
  row: 2
  into: firstUPN
- action: read_range
  workbook: book
  range: A2:C10
  into: matrix
- action: read_column
  workbook: book
  column: A
  start: 1
  end: null
  into: upns
- action: find_row
  workbook: book
  column: A
  value: john@example.com
  start: 2
  into: rowFound
- action: if
  condition: rowFound != null
  then:
    - action: write_cell
      workbook: book
      column: C
      row: =rowFound
      value: Found
  else: []
- action: append_row
  workbook: book
  value: '=["new@example.com", "New user", "Pending"]'
  into: appendedRow
```

Workbook cell values in ordinary expressions use `cell("book", "A", rowNumber)` or `cell("book", "A", rowNumber, "Users")` to explicitly select a sheet for that read. In the visual editor choose Excel cell value type and enter alias, optional sheet, column, and row number/loop variable.

XLSX export uses ExcelJS: supported styles, sheets and formulas are retained, but unsupported Excel features (macros, external connections, advanced workbook structures) are not guaranteed. Write cell writes literal data, not an Excel formula; formula-looking text is escaped on CSV export. Output copies are downloaded through Chrome, never silently written back to the imported file.
