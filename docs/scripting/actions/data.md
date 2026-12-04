# Dataset actions (record arrays)

[Documentation index](../../index.md) · [Physical spreadsheet actions](spreadsheet.md)

Use this simpler model when you only need Excel header-based records and array expressions. Upload an XLSX or CSV in Data first. The original snapshot persists across sidebar and Chrome restarts.

## Import (`import`)

```yaml
- action: import
  dataset: Users.xlsx
  into: rows
```

- `dataset`: exact uploaded filename or saved dataset ID.
- `into`: variable name for an array of records.

Reads the first worksheet; first row is the header. Blank or unsafe headers become Column N; duplicate names get a numeric suffix. Completely empty data rows are omitted. Excel numbers/booleans retain their types, dates are ISO strings, formula cells use cached results when present. CSV values are strings. This model's indices start at zero and are not physical worksheet row numbers.

```yaml
- action: foreach
  source: column(rows, "UserPrincipalName")
  item: upn
  body:
    - action: log
      value: =upn
```

## Export (`export`)

```yaml
- action: export
  value: =results
  filename: Results.xlsx
  format: xlsx
```

- `value`: Value expression or literal. Array of objects produces header columns; array of arrays produces a matrix; scalar/list of scalar values produces a Value column.
- `filename`: output basename.
- `format`: `xlsx` or `csv`. The extension is normalized.

This creates a new result file, not an edit to the original workbook. To preserve worksheet layout and write individual cells, use Open workbook and Export workbook instead. CSV exports escape formula-like content. Chrome may prompt according to the user's download settings.
