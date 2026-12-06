import { lazy, Suspense } from 'react'
import { FiBookOpen, FiCheck } from 'react-icons/fi'
import { CopyButton } from '../../components/CopyButton'
import { Textarea } from '../../components/ui/components/input/Input'
import { Alert } from '../../components/ui/components/alert/Alert'
import { Badge } from '../../components/ui/components/badge/Badge'
import { Accordion } from '../../components/ui/components/accordion/Accordion'
import common from '../../components/AppShell.module.css'
import s from '../builder/WorkflowEditor.module.css'

const Markdown = lazy(() => import('../../components/ui/components/markdown/Markdown').then(module => ({ default: module.Markdown })))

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

const reference = [
  'Workflow format: `name` and `steps`. Each step has an `action` and its settings. Captured element IDs are used in `target`.',
  'Text is literal unless it begins with `=`. Legacy expression conditions and loop sources omit the prefix. Structured conditions use source, operator and operand fields. To start literal text with `=`, use `==`.',
  'Visual If, Else if, Else, End if and End loop cards correspond to structured YAML `if` with `then` and `else` arrays, or loops with `body` arrays. Use `label` with `name`, `goto` with `label`, and `comment` with `text`. Jumps stay within their own action array.',
  'Use `get_url` with `into: currentUrl` to read the current workflow tab URL without capturing an element, then compare that variable in an If / Else expression.',
  'Functions: trim, lower, upper, text, number, len, contains, startsWith, endsWith, split, join, replace, column, append, unique, first, get, record, cell. Custom steps support let, set and return statements. No arbitrary JavaScript or network access.',
  'Use `open_workbook`, `select_sheet`, `read_cell`, `read_range`, `read_column`, `foreach_row`, `find_row`, `write_cell`, `append_row` and `export_workbook` for physical Excel operations. Workbook row and column numbers start at 1. See `docs/index.md` for the complete action reference and AI-agent guide.',
  '**Example** (replace the target IDs with your own captured elements):',
  '```yaml\n' + example + '\n```',
].join('\n\n')

export function ScriptEditor({ source, error, onChange, disabled, onError }: {
  source: string; error: string; onChange: (text: string) => void; disabled: boolean; onError: (message: string) => void
}) {
  return <div className={s.scriptBox}>
    <div className={s.scriptHeader}>
      {error ? <Badge tone="danger">Invalid script</Badge> : <Badge tone="success"><FiCheck /> Synced</Badge>}
      <span className={common.muted}>{source.split('\n').length} lines · YAML</span>
      <CopyButton text={source} onError={onError} />
    </div>
    <Textarea className={s.scriptArea} aria-label="Workflow script" spellCheck={false} autoCapitalize="off"
      autoCorrect="off" value={source} onValueChange={onChange} disabled={disabled} />
    {error && <Alert tone="danger" title="Fix the script to synchronize">{error}</Alert>}
    <p className={common.muted}>Valid changes update the visual workflow automatically. Invalid changes remain in this editor until corrected.</p>
    <Accordion variant="separated" items={[{
      id: 'scripting-reference',
      title: 'Scripting reference',
      showTitleTooltip: false,
      icon: <FiBookOpen />,
      content: <Suspense fallback={<p className={common.muted}>Loading reference…</p>}><Markdown content={reference} size="sm" variant="compact" className={s.help} /></Suspense>,
    }]} />
  </div>
}
