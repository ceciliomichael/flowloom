# Flowloom

A local Chrome Manifest V3 sidebar extension for building visual and scripted browser automation workflows.

## Load in Chrome

From this folder (`auto-ui/ui`):

```powershell
pnpm install
pnpm build
```

Open `chrome://extensions`, enable Developer mode, click **Load unpacked**, and select the `ui/dist` folder. Open an ordinary HTTPS webpage and click the Flowloom toolbar icon to open the side panel. Grant access to the website when prompted. After changes, run `pnpm build` and reload the extension in Chrome. `pnpm dev` is a standalone UI preview and cannot control browser tabs.

## First workflow

1. Open a test webpage or development environment.
2. Select **Pick element**, hover the desired control and click it. Give it a reusable ID, such as `search_field`, and choose an action.
3. Open its step and set the value or read mode. Add steps using the Softsurface action Dropdown.
4. Switch to Script to view/edit the generated YAML. The visual builder updates from valid YAML, and switching back preserves the shared model.
5. Run the workflow and inspect the Run log. A running action may finish before Stop/Pause takes effect.

Use test data and avoid production writes until workflows have been verified. Browser interactions run with your current page session and do not bypass permissions. The picker is not an automatic recorder.

## Spreadsheet example

Import `Users.xlsx` via Data. First sheet, first row as headers. Use the captured element IDs from your own page. A value beginning with `=` is an expression; `==` escapes a literal initial equals sign. Conditions and loop sources are expressions without the prefix.

```yaml
name: Compare user accounts
steps:
  - action: import
    dataset: Users.xlsx
    into: rows
  - action: set
    into: results
    value: =[]
  - action: foreach
    item: row
    source: rows
    body:
      - action: fill
        target: search_field
        value: =row.UserPrincipalName
      - action: click
        target: search_button
      - action: wait
        target: result_user
        timeout: 10000
      - action: read
        target: result_user
        mode: text
        into: found
      - action: script
        code: |
          let matched = lower(trim(found)) == lower(trim(row.UserPrincipalName))
          set results = append(results, record("UserPrincipalName", row.UserPrincipalName, "Matched", matched))
  - action: export
    value: =results
    filename: Results.xlsx
    format: xlsx
```

This is an example, not a site-specific ready-to-run workflow. Capture selectors on your site and wait for the correct result to refresh before reading. For unmatched cases where the result element does not exist, use the read-exists mode and an if/else block.

Expressions support variables, member/index access, arrays, comparisons, arithmetic, logical conditions and documented built-in functions. Custom scripts accept `let`, `set`, and `return` statements, not unrestricted JavaScript. The Script editor has a reference/example. Datasets and run logs are session-only; workflows and element references are saved locally and can be backed up as JSON.

## Development

```powershell
pnpm build
pnpm lint
pnpm test:unit
pnpm exec playwright install chromium
pnpm test:browser
```

The browser test uses a disposable copy of the built extension with access granted only to its local fixture. It can use an existing Chromium executable by setting `AUTO_UI_CHROMIUM` to its absolute path. The production manifest retains optional site permissions. Test browser pages exercise the packaged extension UI and content scripts; real native sidebar behavior and website-specific compatibility still need manual verification.

The complete Softsurface component registry is installed locally. Use `Dropdown` for selection controls and React Icons for application icons.
