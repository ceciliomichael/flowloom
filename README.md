# Flowloom

**Browser automation, without the complexity.**

Flowloom is a local-first Chrome extension for automating repetitive work on web applications. It combines a low-code visual workflow builder, a structured scripting language, and spreadsheet automation in a single browser sidebar.

Designed for everyday business processes, Flowloom makes it possible to turn manual tasks into repeatable workflows without building a dedicated automation application or maintaining complex browser scripts.

## What Flowloom offers

- **Visual workflows:** Build automations using sequential action cards, with conditions, loops, variables, and named jump destinations.
- **Browser automation:** Capture reusable page elements, navigate websites, interact with forms, enter data, wait for page changes, and extract information.
- **Scriptable logic:** Switch between the visual editor and YAML scripting using the same underlying workflow model. A restricted expression language supports custom calculations, comparisons, and data transformations.
- **Excel and CSV integration:** Process records, compare values, read and update worksheet cells, and export results without modifying the original source files.
- **Scheduled execution:** Automate recurring tasks in the background while Chrome is running, using explicitly saved workflows.
- **Execution monitoring:** Inspect run history, action progress, and variable values, with controls to pause, resume, step through, or stop an automation.

## Where it fits

Flowloom is suited to repetitive, structured work such as account validation, data reconciliation, form entry, record checking, and extracting information from internal business applications.

For example, a workflow can read employee records from a spreadsheet, look up each account in a web application, evaluate the results, and export an updated workbook.

## Design philosophy

- **Accessible:** A low-code interface for users who prefer visual workflows, with scripting available for more advanced logic.
- **Readable:** Conditions and loops appear as sequential instructions rather than progressively narrower nested containers.
- **Local-first:** Workflows, captured elements, workbook snapshots, and run history are stored locally. No dedicated backend is required.
- **Controlled:** Automation uses explicitly granted website permissions and existing browser sessions. The scripting engine does not execute arbitrary JavaScript.

Flowloom is a general-purpose browser automation tool rather than a platform-specific integration. Its capabilities depend on website compatibility, browser permissions, and the available page elements.

## Built with

React, TypeScript, Chrome Manifest V3, Softsurface UI, and ExcelJS.

[Project documentation](docs/index.md)
