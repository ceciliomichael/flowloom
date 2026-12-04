import { useRef, useState } from 'react'
import { FiFileText, FiUpload, FiTrash2, FiPlus } from 'react-icons/fi'
import { Button, IconButton } from '../../components/ui/components/button/Button'
import { Card } from '../../components/ui/components/card/Card'
import { EmptyState } from '../../components/ui/components/empty-state/EmptyState'
import { Badge } from '../../components/ui/components/badge/Badge'
import { display } from '../../engine/expressions'
import type { Dataset } from '../../engine/types'
import { importDataset } from './files'
import common from '../../components/AppShell.module.css'

function columnLetter(index: number): string {
  let value = index + 1
  let result = ''
  while (value) {
    value--
    result = String.fromCharCode(65 + value % 26) + result
    value = Math.floor(value / 26)
  }
  return result
}

export function DataPanel({ datasets, running, onImport, onDelete, onUse, onError }: {
  datasets: Dataset[]; running: boolean; onImport: (dataset: Dataset) => void; onDelete: (id: string) => void
  onUse: (dataset: Dataset) => void; onError: (message: string) => void
}) {
  const input = useRef<HTMLInputElement>(null)
  const [loading, setLoading] = useState(false)
  const [expanded, setExpanded] = useState('')
  async function upload(file: File) {
    setLoading(true)
    try {
      const dataset = await importDataset(file)
      onImport(dataset)
      setExpanded(dataset.id)
    } catch (error) { onError(error instanceof Error ? error.message : String(error)) }
    finally { setLoading(false) }
  }
  return <div className={common.stack}>
    <div className={common.row + ' ' + common.between}><h2 className={common.sectionTitle}>Data manager</h2>
      <Button size="sm" variant="primary" leadingIcon={<FiUpload />} disabled={loading || running} onClick={() => input.current?.click()}>{loading ? 'Reading…' : 'Import file'}</Button>
      <input type="file" accept=".xlsx,.csv" ref={input} className={common.hidden} onChange={event => {
        const file = event.currentTarget.files?.[0]
        event.currentTarget.value = ''
        if (file) void upload(file)
      }} />
    </div>
    <p className={common.muted}>Data stays in this panel session. Excel uses the first worksheet and first row as column headers. Up to 20 MB, 10,000 rows and 200 columns.</p>
    {!datasets.length && <Card className={common.card}><EmptyState title="Import Excel or CSV" description="Load a spreadsheet, preview its headers and use its rows in a workflow." icon={<FiFileText size={28} />} /></Card>}
    {datasets.map(dataset => <Card className={common.card} key={dataset.id}>
      <div className={common.row}><FiFileText size={20} /><div className={common.grow}>
        <strong className={common.truncate}>{dataset.name}</strong><p className={common.muted}>{dataset.rows.length.toLocaleString()} rows · {dataset.columns.length} columns</p></div>
        <Badge tone="success">Ready</Badge></div>
      <div className={common.row + ' ' + common.wrap}>
        <Button size="sm" onClick={() => setExpanded(expanded === dataset.id ? '' : dataset.id)}>{expanded === dataset.id ? 'Hide preview' : 'Preview'}</Button>
        <Button size="sm" leadingIcon={<FiPlus />} disabled={running} onClick={() => onUse(dataset)}>Use in workflow</Button>
        <span className={common.grow} />
        <IconButton label="Remove dataset" title="Remove dataset" size="sm" variant="ghost" disabled={running} onClick={() => onDelete(dataset.id)}><FiTrash2 /></IconButton>
      </div>
      {expanded === dataset.id && <>
        <p className={common.muted}>Column references use header names, for example <code>row["{dataset.columns[0]}"]</code> or <code>column(rows, "{dataset.columns[0]}")</code>.</p>
        <div className={common.tableWrap}><table className={common.table}><thead><tr><th>#</th>{dataset.columns.map((column, index) => <th key={column}>{columnLetter(index)} · {column}</th>)}</tr></thead>
          <tbody>{dataset.rows.slice(0, 20).map((row, index) => <tr key={index}><td>{index + 1}</td>{dataset.columns.map(column => <td key={column} title={display(row[column])}>{display(row[column])}</td>)}</tr>)}</tbody></table></div>
        <p className={common.muted}>Showing {Math.min(dataset.rows.length, 20)} of {dataset.rows.length} rows.</p>
      </>}
    </Card>)}
  </div>
}
