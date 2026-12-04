# Logic and control actions

[Documentation index](../../index.md) · [Expressions](../expressions.md)

| Action | Fields | Purpose |
|---|---|---|
| `set` | `into`, `value` (Value) | Assign variable |
| `script` | `code`, optional `into` | Restricted statements, optional returned value |
| `if` | `condition` (expression), `then`, `else` (step arrays) | Conditional branch |
| `foreach` | `source` (array expression), `item`, `body` (step array) | Loop through values |
| `log` | `value` (Value) | Add text/value to run log |
| `assert` | `condition` (expression) | Fail immediately if false |
| `confirm` | `message` (Value) | Manual user confirmation; fail if declined or timed out |

`foreach.source` is an expression with no leading equals. If it evaluates to a non-array, execution fails.

```yaml
name: Search UPN column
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
        else: []
```

Custom script supports at most 100 nonempty statements and 20,000 characters. One statement per line. Blank lines and lines beginning with # are ignored. Allowed statements:

```text
let name = expression
set name = expression
return expression
```

Assignment updates the workflow variable registry. Return ends the script immediately; if `into` is supplied, the returned (or last assigned) value is stored there.

```yaml
- action: script
  code: |
    let matched = lower(trim(found)) == lower(trim(upn))
    set results = append(results, record("UPN", upn, "Matched", matched))
    return matched
  into: lastMatch
```

Initialize `results` with a Set variable action `value: "=[]"` before appending. There is no unrestricted JavaScript, custom function definition, asynchronous script or implicit retry.

Interactive confirmation is for manual runs only; scheduled workflows with any confirm step are rejected, including nested branches. A manual confirmation times out after two minutes if unanswered. Stop and pause take effect at action boundaries; an in-flight action may have already changed the page.
