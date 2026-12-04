---
name: user-preferences
description: Use this file for durable information the AI should carry forward: the user's preferences for how the AI should work and respond (including writing, explanations, tone, and format) and other long-term lessons the user wants remembered. Keep entries concise, actionable, and clear about what is a confirmed preference versus context. Don't treat one-off requests as lasting preferences or present uncertain inferences as facts. Do not record sensitive personal information or secrets. Follow the latest explicit instruction when preferences conflict.
---

- Keep the root `docs/index.md` and categorized scripting/action documentation up to date when the workflow language changes. AI agents should use the documented DSL and exact user-provided workbook names, sheet/column references and captured element IDs to generate runnable YAML.
- The user prefers local uploaded workbook snapshots, not automatic file synchronization. Replace an uploaded snapshot when its source changes; preserve its workflow references and never directly modify the original disk file.
