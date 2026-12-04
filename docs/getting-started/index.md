# Getting started

[Documentation index](../index.md)

## 1. Load the extension

From the project root, install dependencies and build from `ui/`:

```sh
cd ui
pnpm install
pnpm build
```

Open `chrome://extensions`, enable Developer mode, choose Load unpacked, and select `ui/dist`. Reload the extension after subsequent builds. Open an HTTP or HTTPS website and click Auto UI's toolbar icon.

## 2. Capture elements

1. Create or choose a workflow in Workflows.
2. Click Pick element, hover a page element, then click it.
3. Give it a readable display name and a stable script reference ID (e.g. `search_field`).
4. Choose Save element only if you intend to reuse the element in nested workflow actions. Otherwise configure the action and save both.
5. The Elements tab lists reusable IDs. Copy the ID, not the CSS selector or display name, for the YAML `target` field.

Captured locators are associated with website origin, path, and frame. Recapture if the page changes and a locator no longer uniquely matches.

## 3. Import workbook

Open Data, click Import file, select an XLSX or CSV. Auto UI stores a local snapshot in IndexedDB. Uploading another file with exactly the same filename replaces the snapshot and preserves its ID. Different filenames are separate datasets. The original disk file is never modified.

- Use in workflow adds a Load dataset action that creates an array of records from the first sheet and first row headers.
- Open workbook adds a physical workbook action with alias `book`. Choose a worksheet and use Excel row/column coordinates.
- Preview worksheet shows up to 20 nonempty data records, not the physical row numbers of the original sheet.

## 4. Build and run

Use the New action dropdown and Add. Click a step to configure it. For nested If or For each blocks, add child actions inside the relevant branch or LOOP BODY. Switch between Visual and Script; valid YAML updates the same workflow. Save before scheduling.

For values, choose Text, Expression / variable, Number, Boolean, Null, or Excel cell. In the visual Expression / variable field, enter `row.UserPrincipalName` without a leading equals sign. The YAML stores it as `"=row.UserPrincipalName"`. Excel cell mode creates a `cell(...)` expression; first open the corresponding workbook alias.

Manual browser actions use the selected website tab. Grant site permissions when prompted. Run log shows current progress, pause/resume/step/stop, and recent historical executions. Manual and scheduled Chrome runs can continue after the sidebar closes. Browser-only development preview cannot run Chrome interactions or schedules.

For web pages with asynchronous results, wait for an appropriate result element/state before reading. A wait for an already-present element does not guarantee its text has changed.

## 5. Export

Export data creates a new XLSX/CSV from a variable. Export workbook downloads a modified working copy, retaining supported XLSX worksheets, formats and formulas. CSV exports only the selected worksheet. Files use Chrome's downloads settings. Import an updated file explicitly when the original changes.
