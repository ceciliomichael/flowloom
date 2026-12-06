# Logic and control actions

[Documentation index](../../index.md) · [Expressions](../expressions.md)

| Action | Fields | Purpose |
|---|---|---|
| `set` | `into`, `value` (Value) | Assign variable |
| `script` | `code`, optional `into` | Restricted statements, optional returned value |
| `if` | `condition` (structured condition or expression), `then`, `else` (step arrays) | Conditional branch; empty branches continue |
| `foreach` | `source` (array expression), `item`, `body` (step array) | Loop through values |
| `log` | `value` (Value) | Add text/value to run log |
| `assert` | `condition` (structured condition or expression) | Fail immediately if false |
| `confirm` | `message` (Value) | Manual user confirmation; fail if declined or timed out |
| `compare` | `condition`, `into` | Store boolean comparison result |
| `append_variable` | `into`, `value` | Append to list; create list if absent |
| `repeat` | `times` (0–10000), `item`, `body` | Repeat with one-based iteration variable |
| `while` | `condition`, `limit` (1–10000), `body` | Recheck condition each iteration; fail if iteration limit exceeded |
| `break` | None | Exit nearest loop |
| `continue` | None | Skip to next iteration of nearest loop |
| `stop` | None | End workflow successfully |
| `label` | `name` | Named destination in the same action list |
| `goto` | `label` | Jump to a label in the same action list |
| `comment` | `text` | Note with no effect on execution |

Visual If, Else if, Else, End if and End loop are sequential cards of equal width. End markers are automatic, not YAML actions. Else if is a nested `if` that is the only action in the preceding `else` array. Existing structured YAML remains compatible.

Labels are unique within their own action list (root, branch or loop body). Go to may jump forward or backward within that list only. It cannot enter or leave a branch or loop. The global execution budget prevents unbounded jumps.

```yaml
- action: comment
  text: Skip optional work
- action: goto
  label: Continue
- action: log
  value: Skipped
- action: label
  name: Continue
- action: log
  value: Next action
```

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

## Branch on the current website

In Visual mode select Conditions · If, Check = Website domain, Comparison = Equals, Expected value = example.service-now.com. Leave the true section empty, select Add Else on End if, and add Navigate after Else. Put shared actions after End if. No URL variable or captured element is required.

```yaml
name: Ensure website
steps:
  - action: if
    condition:
      source: domain
      operator: equals
      right: example.service-now.com
    then: []
    else:
      - action: navigate
        url: https://example.service-now.com/
  - action: log
    value: Continue common actions
```

Structured conditions have a source of `domain` (exact hostname), `url` (complete URL), `value` (resolve a `left` Value), or `element` (captured `target`). For domain, URL and value, supply `operator` and `right` Value. Operators: equals, not_equals, contains, not_contains, starts_with, ends_with, greater, less, empty, not_empty. Empty/not_empty omit right; empty means null, empty string or empty list. Equality is strict, numerical comparisons require finite numeric conversions, text comparisons are case-sensitive except domain comparisons. Element operators are exists and missing; inaccessible or ambiguous elements are errors, not absent elements. Conditions can be used with If, Assert, Compare and While. Wait for URL accepts URL/domain sources only.

Existing expression-based conditions are still supported. Use Get current URL if you need a reusable URL snapshot:

```yaml
name: Open the correct website
steps:
  - action: get_url
    into: currentUrl
  - action: if
    condition: startsWith(currentUrl, "https://example.service-now.com/")
    then:
      - action: log
        value: Already on the intended website
    else:
      - action: navigate
        url: https://example.service-now.com/
      - action: get_url
        into: currentUrl
```

Use a complete origin followed by a slash to avoid matching unrelated hostnames. Replace the example domain with the actual website. A saved URL is a snapshot, not a live variable.

Loop control acts on the nearest enclosing loop, even inside conditional branches. Loop variables are restored when the loop exits. The global 20,000-step execution budget still applies.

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
