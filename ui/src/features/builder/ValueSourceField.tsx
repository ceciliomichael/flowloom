import { Input } from '../../components/ui/components/input/Input'
import { Dropdown } from '../../components/ui/components/dropdown/Dropdown'
import type { Value } from '../../engine/types'
import common from '../../components/AppShell.module.css'

const cellPattern = /^=cell\(\s*("(?:[^"\\]|\\.)*")\s*,\s*("(?:[^"\\]|\\.)*")\s*,\s*([\w$]+)\s*(?:,\s*("(?:[^"\\]|\\.)*")\s*)?\)$/
function readCell(value: Value) {
  if (typeof value !== 'string') return undefined
  const match = cellPattern.exec(value)
  if (!match) return undefined
  try {
    return { workbook: JSON.parse(match[1]) as string, column: JSON.parse(match[2]) as string, row: match[3], sheet: match[4] ? JSON.parse(match[4]) as string : '' }
  } catch { return undefined }
}
function cellExpression(cell: { workbook: string; column: string; row: string; sheet: string }) {
  return '=cell(' + JSON.stringify(cell.workbook) + ', ' + JSON.stringify(cell.column) + ', ' + (cell.row || 'rowNumber') +
    (cell.sheet ? ', ' + JSON.stringify(cell.sheet) : '') + ')'
}

export function ValueSourceField({ label, value, onChange }: { label: string; value: Value; onChange: (value: Value) => void }) {
  const cell = readCell(value)
  const mode = cell ? 'cell' : value === null ? 'null' : typeof value === 'boolean' ? 'boolean' : typeof value === 'number' ? 'number'
    : value.startsWith('=') && !value.startsWith('==') ? 'expression' : 'text'
  return <div className={common.field}>
    <span>{label}</span>
    <Dropdown label={label + ' type'} size="md" value={mode} onValueChange={next => {
      switch (next) {
        case 'expression': onChange('='); break
        case 'cell': onChange(cellExpression({ workbook: 'book', column: 'A', row: 'rowNumber', sheet: '' })); break
        case 'number': onChange(0); break
        case 'boolean': onChange(true); break
        case 'null': onChange(null); break
        default: onChange(''); break
      }
    }} options={[{ label: 'Text', value: 'text' }, { label: 'Expression / variable', value: 'expression' }, { label: 'Excel cell', value: 'cell' }, { label: 'Number', value: 'number' }, { label: 'Boolean', value: 'boolean' }, { label: 'Null', value: 'null' }]} />
    {cell ? <div className={common.compact}>
      <label className={common.field}><span>Opened workbook alias</span><Input value={cell.workbook} onValueChange={workbook => onChange(cellExpression({ ...cell, workbook }))} /></label>
      <label className={common.field}><span>Worksheet (optional)</span><Input value={cell.sheet} placeholder="Selected worksheet" onValueChange={sheet => onChange(cellExpression({ ...cell, sheet }))} /></label>
      <label className={common.field}><span>Column letter, number or header</span><Input value={cell.column} onValueChange={column => onChange(cellExpression({ ...cell, column }))} /></label>
      <label className={common.field}><span>Row number or loop variable</span><Input value={cell.row} onValueChange={row => { if (/^[\w$]*$/.test(row)) onChange(cellExpression({ ...cell, row })) }} /></label>
      <p className={common.muted}>Open the workbook first. Use rowNumber inside For each row, or enter a physical row number.</p>
    </div> : mode === 'boolean' ? <Dropdown label={label} size="md" value={String(value)} options={[{ label: 'True', value: 'true' }, { label: 'False', value: 'false' }]} onValueChange={next => onChange(next === 'true')} />
      : mode === 'number' ? <Input aria-label={label} size="md" type="number" value={String(value)} onValueChange={next => onChange(Number(next))} />
      : mode === 'null' ? null
      : <Input aria-label={label} size="md" value={mode === 'expression' ? String(value).slice(1) : String(value).replace(/^==/, '=')}
        placeholder={mode === 'expression' ? 'row.UserPrincipalName' : 'Enter text'}
        onValueChange={next => onChange(mode === 'expression' ? '=' + next : next.startsWith('=') ? '=' + next : next)} />}
  </div>
}
