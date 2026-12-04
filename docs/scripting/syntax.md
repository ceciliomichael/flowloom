# Workflow script syntax

[Documentation index](../index.md)

Auto UI uses YAML, not executable JavaScript. A script has exactly two root fields:

```yaml
name: Example workflow
steps:
  - action: set
    into: message
    value: Hello
  - action: log
    value: =message
```

Each step contains an `action` and its documented settings. Unknown fields/actions, duplicate YAML keys, aliases and unsupported values are rejected. Use spaces for indentation. Quote strings containing YAML-special characters, including literal booleans/numbers when you intend text. Scripts are limited to 500,000 characters, 1,000 authored steps and 20 nesting levels; execution is limited to 20,000 steps/loop checks.

## Literal values versus expressions

Fields documented as **Value** accept a string, number, boolean or null.

| YAML value | Interpretation |
|---|---|
| `dogs` | Literal string |
| `42` | Number |
| `"42"` | String |
| `true` | Boolean |
| `null` | Null |
| `"=row.Name"` | Evaluate expression |
| `"=[]"` | Empty array |
| `"==something"` | Literal string starting with equals |

In a visual Expression / variable field omit the leading equals. YAML requires it in Value fields. In contrast, `if.condition`, `assert.condition`, and `foreach.source` are expression strings **without** a leading equals.

Variables are case-sensitive names consisting of letters, digits, underscores or dollar signs; they must not begin with a digit. `__proto__`, `prototype`, and `constructor` are forbidden. Runtime variables begin empty for every run. Loop item variables are restored to their previous values, or removed after the loop. Workbook aliases have the same naming rules but live in a separate runtime workbook registry.

Browser `target` is the exact captured element reference ID; never use a CSS selector unless that selector is literally the saved ID. A filename, sheet name, workbook alias, output filename and variable name are literal settings, not Value expressions.

## Nesting

```yaml
name: Nested actions
steps:
  - action: set
    into: values
    value: '=["John", "Mary"]'
  - action: foreach
    source: values
    item: person
    body:
      - action: if
        condition: person == "John"
        then:
          - action: log
            value: =person
        else:
          - action: log
            value: Skipped
```

The visual and script editors use one validated model. Invalid script drafts are not runnable or saved as the workflow until corrected. See [actions](../index.md) for exact fields.
