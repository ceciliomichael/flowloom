import { useRef, useState } from 'react'
import { FiFileText, FiUpload, FiTrash2, FiPlus } from 'react-icons/fi'
import { Button, IconButton } from '../../components/ui/components/button/Button'
import { Tooltip } from '../../components/ui/components/tooltip/Tooltip'
import { Card } from '../../components/ui/components/card/Card'
import { EmptyState } from '../../components/ui/components/empty-state/EmptyState'
import { Badge } from '../../components/ui/components/badge/Badge'
import { Dropdown } from '../../components/ui/components/dropdown/Dropdown'
import { InlineCode } from '../../components/ui/components/markdown/typography/MarkdownTypography'
import { display } from '../../engine/expressions'
import { loadWorkbook, worksheetDataset } from '../../engine/spreadsheet'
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

export function DataPanel({ datasets, running, onImport, onDelete, onUse, onOpen, onError }: {
  datasets: Dataset[]; running: boolean; onImport: (dataset: Dataset) => Promise<Dataset>; onDelete: (id: string) => void
  onUse: (dataset: Dataset) => void; onOpen: (dataset: Dataset) => void; onError: (message: string) => void
}) {
  const input = useRef<HTMLInputElement>(null)
  const [loading, setLoading] = useState(false)
  const [expanded, setExpanded] = useState('')
  const [preview, setPreview] = useState<{ datasetId: string; sheet: string; data: Dataset } | null>(null)
  async function selectSheet(dataset: Dataset, sheet: string) {
    try {
      const workbook = await loadWorkbook(dataset)
      const selected = workbook.getWorksheet(sheet)
      if (!selected) throw new Error('Worksheet not found')
      setPreview({ datasetId: dataset.id, sheet, data: worksheetDataset(dataset.name, selected) })
    } catch (error) { onError(String(error)) }
  }
  async function upload(file: File) {
    setLoading(true)
    try {
      const dataset = await importDataset(file)
      const saved = await onImport(dataset)
      setPreview(null)
      setExpanded(saved.id)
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
    <p className={common.muted}>Workbooks are saved locally, including across Chrome restarts. Upload the same filename to replace its snapshot. Load dataset uses the first sheet and first row as headers; Open workbook supports physical cells on any sheet. Up to 20 MB, 10,000 data rows and 200 columns per sheet.</p>
    {!datasets.length && <Card className={common.card}><EmptyState title="Import Excel or CSV" description="Load a spreadsheet, preview its headers and use its rows in a workflow." icon={<FiFileText size={28} />} /></Card>}
    {datasets.map(dataset => {
      const current = preview?.datasetId === dataset.id ? preview.data : dataset
      return <Card className={common.card} key={dataset.id}>
      <div className={common.row}><FiFileText size={20} /><div className={common.grow}>
        <strong className={common.truncate}>{dataset.name}</strong><p className={common.muted}>{dataset.rows.length.toLocaleString()} rows · {dataset.columns.length} columns</p></div>
        <Badge tone="success">Ready</Badge></div>
      <div className={common.row + ' ' + common.wrap}>
        <Button size="sm" onClick={() => setExpanded(expanded === dataset.id ? '' : dataset.id)}>{expanded === dataset.id ? 'Hide preview' : 'Preview'}</Button>
        <Button size="sm" leadingIcon={<FiPlus />} disabled={running} onClick={() => onUse(dataset)}>Use in workflow</Button>
        <Button size="sm" leadingIcon={<FiPlus />} disabled={running} onClick={() => onOpen(dataset)}>Open workbook</Button>
        <span className={common.grow} />
        <Tooltip content="Remove dataset"><IconButton label="Remove dataset" size="sm" variant="ghost" disabled={running} onClick={() => onDelete(dataset.id)}><FiTrash2 /></IconButton></Tooltip>
      </div>
      {expanded === dataset.id && <>
        {!!dataset.sheets?.length && <Dropdown label="Preview worksheet" disabled={loading} value={preview?.datasetId === dataset.id ? preview.sheet : dataset.sheets[0].name}
          options={dataset.sheets.map(sheet => ({ value: sheet.name, label: sheet.name }))} onValueChange={sheet => void selectSheet(dataset, sheet)} />}
        <p className={common.muted}>Header references: <InlineCode>{'row[' + JSON.stringify(current.columns[0]) + ']'}</InlineCode> or <InlineCode>{'column(rows, ' + JSON.stringify(current.columns[0]) + ')'}</InlineCode>. This preview omits empty rows.</p>
        <div className={common.tableWrap}><table className={common.table}><thead><tr><th>#</th>{current.columns.map((column, index) => <th key={column}>{columnLetter(index)} · {column}</th>)}</tr></thead>
          <tbody>{current.rows.slice(0, 20).map((row, index) => <tr key={index}><td>{index + 1}</td>{current.columns.map(column => <td key={column}><Tooltip className={common.cellTooltip} content={display(row[column])} onlyWhenTruncated focusTrigger={false}><span>{display(row[column])}</span></Tooltip></td>)}</tr>)}</tbody></table></div>
        <p className={common.muted}>Showing {Math.min(current.rows.length, 20)} of {current.rows.length} rows.</p>
      </>}
    </Card>})}
  </div>
}
