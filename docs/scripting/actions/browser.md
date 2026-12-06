# Browser actions

[Documentation index](../../index.md) · [Syntax](../syntax.md)

Tab-level browser and focused keyboard actions do not require a captured element. Element-specific actions reference a captured element `target` (literal ID). **Value** fields accept literals or expressions as described in the syntax reference.

| Action | Required fields | Description |
|---|---|---|
| `navigate` | `url` (Value) | HTTP(S) URL or relative URL resolved against the target tab |
| `get_url` | `into` | Save the current HTTP(S) workflow tab URL into a variable (no element required) |
| `refresh` | None | Reload current tab |
| `go_back` | None | Navigate backward in tab history |
| `go_forward` | None | Navigate forward in tab history |
| `click` | `target` | Click the captured element |
| `double_click` | `target` | Click twice and dispatch a double-click event |
| `hover` | `target` | Dispatch synthetic mouse and pointer enter/over events |
| `scroll_to` | `target` | Scroll a captured element into view |
| `scroll_page` | `pixels` (integer -100000 to 100000) | Scroll the main page vertically; negative goes up |
| `fill` | `target`, `value` (Value) | Replace field contents with the resolved value |
| `clear_field` | `target` | Clear an editable field |
| `select` | `target`, `value` (Value) | Select native option by value or label |
| `check` | `target`, `value` (Value) | Set checkbox/radio state; use boolean |
| `press` | `target`, `value` (Value) | Focus and dispatch supported key combination |
| `press_focused` | `value` (Value) | Press key on current focused element without a capture |
| `type_text` | `value` (Value) | Insert text at caret in focused text input or textarea |
| `read` | `target`, `mode`, `into` | Store extracted value in a variable |
| `wait` | `target`, `timeout` (number) | Wait for a visible matching element, timeout in ms (0–120000) |
| `wait_url` | `condition` (structured URL/domain condition), `timeout` (integer ms, 0–120000) | Wait for the workflow tab URL to match |
| `delay` | `milliseconds` (integer, 0–120000) | Abortable pause |

Browser history commands require access to the starting website and verify access after navigation. The browser may navigate to a history entry before the destination permission can be checked. Focused input works in the main document and open shadow roots, not inside an iframe. Hover emits synthetic events, not physical pointer movement or CSS hover state. Double-click may trigger both click handlers and the double-click handler; test before using on consequential controls.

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

Get current URL reads the pinned execution tab's complete URL, including query and fragment, after any pending navigation finishes. It can be added anywhere, including inside a loop or a TRUE/FALSE branch. Read again after navigation to refresh the variable. Avoid logging URLs containing sensitive query parameters. See [Logic](logic.md) for a conditional example.

Keyboard automation is debugger-free. Supported ordinary operations include Enter, Tab/Shift+Tab, Ctrl+A, Backspace/Delete, Home/End, ArrowLeft/Right, Space and printable keys. Native select arrow keys are supported. Synthetic events are not trusted native keyboard events; some custom controls, clipboard/browser shortcuts and cross-frame tab order are unsupported. Hidden, disabled, file/password or read-only controls are not general-purpose editable targets.
