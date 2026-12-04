# Expressions and functions

[Documentation index](../index.md) · [Script syntax](syntax.md)

The expression evaluator uses a restricted jsep syntax tree. No arbitrary JavaScript, DOM, network, filesystem, eval, imports, methods on objects, or user-defined function calls. Use expressions only in documented expression/Value fields. Custom script statements are described in [Logic](actions/logic.md).

## Values and access

- Strings, finite numbers, booleans, null, arrays, variables.
- Array indices are **zero-based**: `rows[0]` is the first data record.
- Property access: `row.UserPrincipalName`, `row["Display Name"]`.
- Missing own property returns null; unknown variable throws. Dangerous property names are blocked.
- Operators: `+`, `-`, `*`, `/`, `%`, comparisons `== != === !== < <= > >=`, logical `&& || ??`, unary `! - +`, ternary `condition ? a : b`.
- Equality is strict, even with `==`. Convert numbers/text explicitly. Strings concatenate with `+`; otherwise arithmetic converts to finite numbers. Division by zero fails.
- Conditions use truthiness. Blank imported cells may be null or empty strings; test both when necessary.

## All built-in functions

| Function | Meaning / example |
|---|---|
| `trim(v)` | Trim surrounding whitespace |
| `lower(v)`, `upper(v)` | Lowercase/uppercase text |
| `text(v)` | Convert to text; null becomes empty |
| `number(v)` | Convert to finite number or error |
| `len(v)` | String or array length |
| `contains(v, item)` | Exact array membership or substring |
| `startsWith(v, prefix)` | Text starts with prefix |
| `endsWith(v, suffix)` | Text ends with suffix |
| `split(v, separator)` | Split text into array |
| `join(array, separator)` | Join array values into text |
| `replace(v, from, to)` | Replace all literal occurrences |
| `column(rows, "Header")` | Extract one property from every record |
| `append(array, value)` | Return a new array with value appended |
| `unique(array)` | Return array with duplicate primitive values removed |
| `first(array)` | First item or null |
| `get(value, key)` | Own property or null |
| `record("Key", value, ...)` | Object from alternating key/value arguments |
| `cell("book", "A", 2)` | Read physical cell from currently selected sheet of an opened workbook |
| `cell("book", "header:UPN", rowNumber, "Users")` | Read physical row from named sheet |

Cell access is only available in the workflow interpreter after Open workbook. Row and numeric column coordinates are one-based; see [spreadsheet reference](actions/spreadsheet.md).

## Examples

```text
column(rows, "UserPrincipalName")
lower(trim(row.UserPrincipalName)) == lower(trim(found))
row["Display Name"]
cell("book", "A", rowNumber)
cell("book", 1, 2)
append(results, record("UPN", upn, "Matched", found == upn))
```

Expressions are limited to 10,000 characters and 80 AST levels. They have no side effects except explicit variable assignments in a Custom script action. Spreadsheet mutation requires an explicit write action.
