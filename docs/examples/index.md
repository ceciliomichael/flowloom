# Copy-ready workflow examples

[Documentation index](../index.md)

All browser target IDs and filenames must match your own captured elements and saved datasets. These examples show syntax, not tested actions on your real websites.

## Search each UPN (simple dataset)

```yaml
name: Search each UPN
steps:
  - action: import
    dataset: Users.xlsx
    into: rows
  - action: foreach
    source: column(rows, "UserPrincipalName")
    item: upn
    body:
      - action: if
        condition: trim(upn) != ""
        then:
          - action: fill
            target: search_field
            value: =upn
          - action: press
            target: search_field
            value: Enter
          - action: wait
            target: result_user
            timeout: 10000
        else: []
```

## Compare results and export a new table

```yaml
name: Compare UPN results
steps:
  - action: import
    dataset: Users.xlsx
    into: rows
  - action: set
    into: results
    value: "=[]"
  - action: foreach
    item: row
    source: rows
    body:
      - action: if
        condition: trim(row.UserPrincipalName) != ""
        then:
          - action: fill
            target: search_field
            value: =row.UserPrincipalName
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
          - action: script
            code: |
              let matched = lower(trim(found)) == lower(trim(row.UserPrincipalName))
              set results = append(results, record("UserPrincipalName", row.UserPrincipalName, "Matched", matched))
        else: []
  - action: export
    value: =results
    filename: Results.xlsx
    format: xlsx
```

## Read a workbook without headers from row 1

```yaml
name: Read first column
steps:
  - action: open_workbook
    dataset: List.xlsx
    workbook: book
  - action: select_sheet
    workbook: book
    sheet: Sheet1
  - action: read_column
    workbook: book
    column: 1
    start: 1
    end: null
    into: values
  - action: foreach
    source: values
    item: value
    body:
      - action: log
        value: =value
```

## Read physical cells, update results and export working copy

```yaml
name: Verify users and update workbook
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
      - action: read_cell
        workbook: book
        column: A
        row: =rowNumber
        into: upn
      - action: if
        condition: trim(upn) != ""
        then:
          - action: fill
            target: search_field
            value: =upn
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
            value: '=lower(trim(found)) == lower(trim(upn)) ? "Matched" : "Not matched"'
        else: []
  - action: export_workbook
    workbook: book
    filename: Users-checked.xlsx
    format: xlsx
```

For scheduling, save the desired workflow and configure a schedule separately. Add a Navigate step if the workflow requires navigation beyond the schedule's starting URL. See [scheduling](../scheduling/index.md).
