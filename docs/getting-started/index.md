# Getting started

[Documentation index](../index.md)

## 1. Load the extension

From the project root, install dependencies and build from `ui/`:

```sh
cd ui
pnpm install
pnpm build
```

Open `chrome://extensions`, enable Developer mode, choose Load unpacked, and select `ui/dist`. Reload the extension after subsequent builds. Open an HTTP or HTTPS website and click Flowloom's toolbar icon.

## 2. Capture elements

1. Create or choose a workflow in Workflows.
2. Click Pick element, hover a page element, then click it.
3. Give it a readable display name and a stable script reference ID (e.g. `search_field`).
4. Choose Save element only if you intend to reuse the element in nested workflow actions. Otherwise configure the action and save both.
5. The Elements tab lists reusable IDs. Copy the ID, not the CSS selector or display name, for the YAML `target` field.

Captured locators are associated with website origin, path, and frame. Recapture if the page changes and a locator no longer uniquely matches.

To assign an element to an existing browser step, expand the step and click **Pick** beside Captured element. Capture the webpage element, name it, and select **Assign to step**. The existing action, value and position stay unchanged. This also works inside loop bodies and conditional branches.

## 3. Import workbook

Open Data, click Import file, select an XLSX or CSV. Flowloom stores a local snapshot in IndexedDB. Uploading another file with exactly the same filename replaces the snapshot and preserves its ID. Different filenames are separate datasets. The original disk file is never modified.

- Use in workflow adds a Load dataset action that creates an array of records from the first sheet and first row headers.
- Open workbook adds a physical workbook action with alias `book`. Choose a worksheet and use Excel row/column coordinates.
- Preview worksheet shows up to 20 nonempty data records, not the physical row numbers of the original sheet.

## 4. Build and run

Filter by Action category, select New action and click Add at the bottom of the list. Click a card to select where the next action will go; clicking the selected card again clears the selection so Add appends to the workflow. If and loop actions automatically create matching End if and End loop cards. Select If or a loop to add inside it, select Else to add to the false branch, or select an end card to continue after the block. Use Add Else or Add Else if on End if for alternatives. Expand an action to configure it directly in its card. All cards remain the same width regardless of nesting. Context text identifies the controlling condition or loop by step number. Empty branches continue without a placeholder.

Drag a step handle to reorder steps in the same list or branch. Moving an If or loop moves its entire block; its boundaries remain paired. The accent insertion line shows where the step will land. Move up/down buttons are also available inside expanded action cards. Use Comment for notes, Label to mark a destination, and Go to label to jump within the same action list.

Switch between Visual and Script; valid YAML updates the same draft. Press Ctrl + S (Cmd + S on macOS) or click Save to commit workflows and captured elements permanently. Invalid YAML prevents saving. Closing and reopening the panel in the same Chrome session restores the temporary draft, view, editor mode, action and branch expansion, and view scroll positions. Save before closing Chrome or reloading the extension. Scheduled runs use the last explicitly saved version; manual runs use the current valid draft.

For values, choose Text, Variable / row column, Number, Boolean, Null, List, Excel cell or advanced Expression / variable. The variable selector offers outputs of preceding steps and current loop items/record columns; For each can select a loaded dataset or one of its columns. Initialize lists before loops if later actions need them. Excel cell mode offers opened workbooks, worksheets, columns and current loop rows. The YAML stores generated expressions automatically. In advanced expression fields omit the leading equals sign.

To check a website visually, add If, select Website domain or Current page URL, select a comparison and enter the expected value. Add only the actions you need between matching boundaries. See [Logic and control](../scripting/actions/logic.md). Tab-level and current-focus actions need no element capture.

Manual browser actions use the selected website tab. Grant site permissions when prompted. Run log shows current progress, pause/resume/step/stop, and recent historical executions. Manual and scheduled Chrome runs can continue after the sidebar closes. Browser-only development preview cannot run Chrome interactions or schedules.

In Chrome, Run workflow is disabled on non-HTTP(S) tabs unless the first top-level step is Navigate to an absolute HTTP(S) URL. In that case the workflow navigates the selected tab to the destination first. Relative URLs require an existing website tab. Scheduled workflows are unaffected.

For web pages with asynchronous results, wait for an appropriate result element/state before reading. A wait for an already-present element does not guarantee its text has changed.

## 5. Export

Export data creates a new XLSX/CSV from a variable. Export workbook downloads a modified working copy, retaining supported XLSX worksheets, formats and formulas. CSV exports only the selected worksheet. Files use Chrome's downloads settings. Import an updated file explicitly when the original changes.
