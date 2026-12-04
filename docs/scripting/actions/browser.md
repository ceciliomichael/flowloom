# Browser actions

[Documentation index](../../index.md) · [Syntax](../syntax.md)

All browser steps except Navigate reference a captured element `target` (literal ID). **Value** fields accept literals or expressions as described in the syntax reference.

| Action | Required fields | Description |
|---|---|---|
| `navigate` | `url` (Value) | HTTP(S) URL or relative URL resolved against the target tab |
| `click` | `target` | Click the captured element |
| `fill` | `target`, `value` (Value) | Replace field contents with the resolved value |
| `select` | `target`, `value` (Value) | Select native option by value or label |
| `check` | `target`, `value` (Value) | Set checkbox/radio state; use boolean |
| `press` | `target`, `value` (Value) | Focus and dispatch supported key combination |
| `read` | `target`, `mode`, `into` | Store extracted value in a variable |
| `wait` | `target`, `timeout` (number) | Wait for a visible matching element, timeout in ms (0–120000) |

Read modes:

| Mode | Output |
|---|---|
| `text` | Element text |
| `value` | Field value |
| `attribute` | Attribute value; also supply literal `attribute` |
| `checked` | Boolean checked state |
| `exists` | Boolean existence check (non-waiting) |
| `table` | Extracted table records |

Example:

```yaml
name: Search user
steps:
  - action: navigate
    url: https://example.com/users
  - action: wait
    target: search_field
    timeout: 15000
  - action: fill
    target: search_field
    value: john@example.com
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
  - action: log
    value: =found
```

Replace the example URL and element IDs with actual captured references. Navigation requires granted host permission, including redirects. Ambiguous or missing locators fail instead of choosing arbitrary targets. Writes are not automatically replayed on uncertain responses.

Keyboard automation is debugger-free. Supported ordinary operations include Enter, Tab/Shift+Tab, Ctrl+A, Backspace/Delete, Home/End, ArrowLeft/Right, Space and printable keys. Native select arrow keys are supported. Synthetic events are not trusted native keyboard events; some custom controls, clipboard/browser shortcuts and cross-frame tab order are unsupported. Hidden, disabled, file/password or read-only controls are not general-purpose editable targets.
