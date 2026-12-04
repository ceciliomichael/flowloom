import { FiBookOpen, FiCheck, FiClipboard } from 'react-icons/fi'
import { Button } from '../../components/ui/components/button/Button'
import { Textarea } from '../../components/ui/components/input/Input'
import { Alert } from '../../components/ui/components/alert/Alert'
import { Badge } from '../../components/ui/components/badge/Badge'
import common from '../../components/AppShell.module.css'
import s from '../builder/WorkflowEditor.module.css'

const example = `name: Validate user accounts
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
      - action: read
        target: result_user
        mode: text
        into: found
      - action: if
        condition: lower(trim(found)) == lower(trim(row.UserPrincipalName))
        then:
          - action: log
            value: Matched
        else:
          - action: log
            value: Not matched
      - action: script
        code: |
          let matched = lower(trim(found)) == lower(trim(row.UserPrincipalName))
          set results = append(results, record("UserPrincipalName", row.UserPrincipalName, "Matched", matched))
  - action: export
    value: =results
    filename: Results.xlsx
    format: xlsx`

export function ScriptEditor({ source, error, onChange, disabled, onCopy }: {
  source: string; error: string; onChange: (text: string) => void; disabled: boolean; onCopy: () => void
}) {
  return <div className={s.scriptBox}>
    <div className={s.scriptHeader}>
      {error ? <Badge tone="danger">Invalid script</Badge> : <Badge tone="success"><FiCheck /> Synced</Badge>}
      <span className={common.muted}>{source.split('\n').length} lines · YAML</span>
      <Button size="sm" variant="ghost" leadingIcon={<FiClipboard />} onClick={onCopy}>Copy</Button>
    </div>
    <Textarea className={s.scriptArea} aria-label="Workflow script" spellCheck={false} autoCapitalize="off"
      autoCorrect="off" value={source} onValueChange={onChange} disabled={disabled} />
    {error && <Alert tone="danger" title="Fix the script to synchronize">{error}</Alert>}
    <p className={common.muted}>Valid changes update the visual workflow automatically. Invalid changes remain in this editor until corrected.</p>
    <details className={s.help}>
      <summary><FiBookOpen /> Scripting reference</summary>
      <p>Workflow format: <code>name</code> and <code>steps</code>. Each step has an <code>action</code> and its settings. Captured element IDs are used in <code>target</code>.</p>
      <p>Text is literal unless it begins with <code>=</code>. Conditions and loop sources are expressions without the prefix. To start literal text with =, use ==.</p>
      <p>Functions: trim, lower, upper, text, number, len, contains, startsWith, endsWith, split, join, replace, column, append, unique, first, get, record, cell. Custom steps support let, set and return statements. No arbitrary JavaScript or network access.</p>
      <p>Use open_workbook, select_sheet, read_cell, read_range, read_column, foreach_row, find_row, write_cell, append_row and export_workbook for physical Excel operations. Workbook row and column numbers start at 1. See the project documentation at docs/index.md for the complete action reference and AI-agent guide.</p>
      <p>Example (replace the target IDs with your own captured elements):</p>
      <pre className={common.code}>{example}</pre>
      <Button size="sm" variant="secondary" onClick={() => void navigator.clipboard.writeText(example)}>Copy example</Button>
    </details>
  </div>
}
