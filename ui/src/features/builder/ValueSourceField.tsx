import { Input } from '../../components/ui/components/input/Input'
import { Dropdown } from '../../components/ui/components/dropdown/Dropdown'
import type { Value } from '../../engine/types'
import { useBuilderScope, variableOptions } from './scope'
import { ListValueField } from './ListValueField'
import { columnLetter } from '../../engine/spreadsheet'
import common from '../../components/AppShell.module.css'

function readLiteralList(value: Value): Value[] | undefined {
  if (typeof value !== 'string' || !value.startsWith('=[')) return undefined
  try {
    const parsed: unknown = JSON.parse(value.slice(1))
    if (Array.isArray(parsed) && parsed.every(item => item === null || ['string', 'boolean', 'number'].includes(typeof item))) return parsed
  } catch { /* An advanced expression remains editable as an expression. */ }
  return undefined
}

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
  const scope = useBuilderScope()
  const variables = variableOptions(scope)
  const reference = typeof value === 'string' && variables.find(item => value === '=' + item.value)
  const cell = readCell(value)
  const list = readLiteralList(value)
  const book = scope.books.find(item => item.alias === cell?.workbook)
  const sheet = book?.dataset?.sheets?.find(item => item.name === (cell?.sheet || book.sheet))
  const mode = cell ? 'cell' : reference ? 'variable' : list ? 'list' : value === null ? 'null' : typeof value === 'boolean' ? 'boolean' : typeof value === 'number' ? 'number'
    : value.startsWith('=') && !value.startsWith('==') ? 'expression' : 'text'
  return <div className={common.field}>
    <span>{label}</span>
    <Dropdown label={label + ' type'} size="md" value={mode} onValueChange={next => {
      switch (next) {
        case 'expression': onChange('='); break
        case 'variable': onChange('=' + (variables[0]?.value ?? '')); break
        case 'list': onChange('=[]'); break
        case 'cell': onChange(cellExpression({ workbook: scope.books[0]?.alias ?? 'book', column: 'A', row: scope.variables.find(item => item.kind === 'rowNumber')?.name ?? '2', sheet: '' })); break
        case 'number': onChange(0); break
        case 'boolean': onChange(true); break
        case 'null': onChange(null); break
        default: onChange(''); break
      }
    }} options={[{ label: 'Text', value: 'text' }, { label: 'Variable / row column', value: 'variable', disabled: !variables.length }, { label: 'Excel cell', value: 'cell' }, { label: 'Number', value: 'number' }, { label: 'Boolean', value: 'boolean' }, { label: 'Null', value: 'null' }, { label: 'List', value: 'list' }, { label: 'Expression / variable', value: 'expression' }]} />
    {cell ? <div className={common.compact}>
      <label className={common.field}><span>Opened workbook alias</span><Input value={cell.workbook} onValueChange={workbook => onChange(cellExpression({ ...cell, workbook }))} /></label>
      {!!scope.books.length && <Dropdown label="Choose opened workbook" value={cell.workbook} options={scope.books.map(book => ({ value: book.alias, label: book.alias + ' · ' + (book.dataset?.name ?? 'Workbook') }))} onValueChange={workbook => onChange(cellExpression({ ...cell, workbook, sheet: '' }))} />}
      <label className={common.field}><span>Worksheet (optional)</span><Input value={cell.sheet} placeholder="Selected worksheet" onValueChange={sheet => onChange(cellExpression({ ...cell, sheet }))} /></label>
      {!!book?.dataset?.sheets?.length && <Dropdown label="Choose worksheet for cell" value={cell.sheet} options={[{ value: '', label: 'Current worksheet' }, ...book.dataset.sheets.map(sheet => ({ value: sheet.name, label: sheet.name }))]} onValueChange={sheet => onChange(cellExpression({ ...cell, sheet }))} />}
      <label className={common.field}><span>Column letter, number or header</span><Input value={cell.column} onValueChange={column => onChange(cellExpression({ ...cell, column }))} /></label>
      {!!book?.dataset && <Dropdown label="Choose column" value={cell.column} options={Array.from({length: sheet?.columns ?? book.dataset.columns.length}, (_, i) => {
        const letter = columnLetter(i + 1)
        const header = !sheet || sheet.name === book.dataset?.sheets?.[0]?.name ? book.dataset?.columns[i] : undefined
        return { value: letter, label: header ? letter + ' · ' + header : letter }
      })} onValueChange={column => onChange(cellExpression({ ...cell, column }))} />}
      <label className={common.field}><span>Row number or loop variable</span><Input value={cell.row} onValueChange={row => { if (/^[\w$]*$/.test(row)) onChange(cellExpression({ ...cell, row })) }} /></label>
      {!!scope.variables.filter(item => item.kind === 'rowNumber').length && <Dropdown label="Use current loop row" value={cell.row} options={scope.variables.filter(item => item.kind === 'rowNumber').map(item => ({ value: item.name, label: item.name }))} onValueChange={row => onChange(cellExpression({ ...cell, row }))} />}
      <p className={common.muted}>Open the workbook first. Use rowNumber inside For each row, or enter a physical row number.</p>
    </div> : list ? <ListValueField items={list} onChange={onChange} /> : mode === 'variable' ? <Dropdown label={label + ' variable'} value={String(value).slice(1)} options={variables} onValueChange={next => onChange('=' + next)} /> : mode === 'boolean' ? <Dropdown label={label} size="md" value={String(value)} options={[{ label: 'True', value: 'true' }, { label: 'False', value: 'false' }]} onValueChange={next => onChange(next === 'true')} />
      : mode === 'number' ? <Input aria-label={label} size="md" type="number" value={String(value)} onValueChange={next => onChange(Number(next))} />
      : mode === 'null' ? null
      : <Input aria-label={label} size="md" value={mode === 'expression' ? String(value).slice(1) : String(value).replace(/^==/, '=')}
        placeholder={mode === 'expression' ? 'row.UserPrincipalName' : 'Enter text'}
        onValueChange={next => onChange(mode === 'expression' ? '=' + next : next.startsWith('=') ? '=' + next : next)} />}
  </div>
}
