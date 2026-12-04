import type { ReactNode } from 'react'
import { Input, Textarea } from '../../components/ui/components/input/Input'
import { Dropdown } from '../../components/ui/components/dropdown/Dropdown'
import type { Dataset, Locator, Step } from '../../engine/types'
import { ValueSourceField as ValueField } from './ValueSourceField'
import common from '../../components/AppShell.module.css'

function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className={common.field}><span>{label}</span>{children}</label>
}

function DropdownField({ label, children }: { label: string; children: ReactNode }) {
  return <div className={common.field}><span>{label}</span>{children}</div>
}

function TextField({ label, value, onChange, placeholder }: { label: string; value: string; onChange: (value: string) => void; placeholder?: string }) {
  return <Field label={label}><Input size="md" value={value} onValueChange={onChange} placeholder={placeholder} /></Field>
}


export function StepFields({ step, onChange, elements, datasets, fixedTarget = false }: {
  step: Step; onChange: (step: Step) => void; elements: Locator[]; datasets: Dataset[]; fixedTarget?: boolean
}) {
  const target = !fixedTarget && 'target' in step ? <DropdownField label="Captured element">
    <Dropdown label="Captured element" size="md" value={step.target} placeholder="Select an element"
      options={[...(!elements.some(item => item.id === step.target) && step.target ? [{ value: step.target, label: step.target + ' (missing)' }] : []),
        ...elements.map(item => ({ value: item.id, label: item.name + ' · ' + item.id }))]}
      onValueChange={value => onChange({ ...step, target: value })} />
  </DropdownField> : null
  switch (step.action) {
    case 'navigate': return <ValueField label="Page URL (absolute or relative)" value={step.url} onChange={url => onChange({ ...step, url })} />
    case 'click': return target
    case 'fill': case 'select': case 'check': case 'press':
      return <>{target}<ValueField label={step.action === 'press' ? 'Key' : 'Value'} value={step.value} onChange={value => onChange({ ...step, value })} /></>
    case 'read': return <>{target}
      <DropdownField label="Read operation"><Dropdown label="Read operation" size="md" value={step.mode}
        options={[{ value: 'text', label: 'Get text content' }, { value: 'value', label: 'Get field value' }, { value: 'attribute', label: 'Get attribute' },
          { value: 'checked', label: 'Get checked state' }, { value: 'exists', label: 'Check existence' }, { value: 'table', label: 'Extract table rows' }]}
        onValueChange={mode => onChange({ ...step, mode: mode as typeof step.mode })} /></DropdownField>
      {step.mode === 'attribute' && <TextField label="Attribute name" value={step.attribute ?? ''} onChange={attribute => onChange({ ...step, attribute })} placeholder="href" />}
      <TextField label="Save into variable" value={step.into} onChange={into => onChange({ ...step, into })} /></>
    case 'wait': return <>{target}<Field label="Timeout (milliseconds)">
      <Input size="md" type="number" min={0} max={120000} value={step.timeout} onValueChange={next => onChange({ ...step, timeout: Number(next) })} />
    </Field></>
    case 'set': return <><TextField label="Variable name" value={step.into} onChange={into => onChange({ ...step, into })} />
      <ValueField label="Value" value={step.value} onChange={value => onChange({ ...step, value })} /></>
    case 'script': return <><Field label="Custom script (let / set / return)">
      <Textarea rows={4} spellCheck={false} value={step.code} onValueChange={code => onChange({ ...step, code })} />
    </Field><TextField label="Save return value into (optional)" value={step.into ?? ''} onChange={into => onChange({ ...step, into })} /></>
    case 'if': case 'assert': return <TextField label="Condition expression" value={step.condition} onChange={condition => onChange({ ...step, condition })} placeholder="lower(found) == lower(row.UserPrincipalName)" />
    case 'foreach': return <><TextField label="Array expression" value={step.source} onChange={source => onChange({ ...step, source })} placeholder="rows" />
      <TextField label="Item variable" value={step.item} onChange={item => onChange({ ...step, item })} /></>
    case 'import': return <><TextField label="Dataset filename" value={step.dataset} onChange={dataset => onChange({ ...step, dataset })} placeholder="Users.xlsx" />
      {datasets.length > 0 && <Dropdown label="Choose loaded dataset" size="md" value={datasets.some(item => item.name === step.dataset) ? step.dataset : ''} placeholder="Choose a loaded file"
        options={datasets.map(item => ({ value: item.name, label: item.name }))} onValueChange={dataset => onChange({ ...step, dataset })} />}
      <TextField label="Save rows into variable" value={step.into} onChange={into => onChange({ ...step, into })} /></>
    case 'open_workbook': return <>
      <TextField label="Workbook filename" value={step.dataset} onChange={dataset => onChange({ ...step, dataset })} />
      {datasets.length > 0 && <Dropdown label="Choose saved workbook" value={step.dataset} options={datasets.map(item => ({ value: item.name, label: item.name }))} onValueChange={dataset => onChange({ ...step, dataset })} />}
      <TextField label="Workbook alias" value={step.workbook} onChange={workbook => onChange({ ...step, workbook })} />
    </>
    case 'select_sheet': return <>
      <TextField label="Workbook alias" value={step.workbook} onChange={workbook => onChange({ ...step, workbook })} />
      <TextField label="Worksheet name" value={step.sheet} onChange={sheet => onChange({ ...step, sheet })} />
      {datasets.some(item => item.sheets?.length) && <Dropdown label="Choose worksheet" value={step.sheet} options={[...new Set(datasets.flatMap(item => item.sheets?.map(sheet => sheet.name) ?? []))].map(name => ({ value: name, label: name }))} onValueChange={sheet => onChange({ ...step, sheet })} />}
    </>
    case 'read_cell': case 'write_cell': return <>
      <TextField label="Workbook alias" value={step.workbook} onChange={workbook => onChange({ ...step, workbook })} />
      <ValueField label="Column (letter, number or header)" value={step.column} onChange={column => onChange({ ...step, column })} />
      <ValueField label="Row number" value={step.row} onChange={row => onChange({ ...step, row })} />
      {step.action === 'read_cell' ? <TextField label="Save into variable" value={step.into} onChange={into => onChange({ ...step, into })} /> : <ValueField label="Value" value={step.value} onChange={value => onChange({ ...step, value })} />}
    </>
    case 'read_range': return <>
      <TextField label="Workbook alias" value={step.workbook} onChange={workbook => onChange({ ...step, workbook })} />
      <ValueField label="Range (e.g. A1:C10)" value={step.range} onChange={range => onChange({ ...step, range })} />
      <TextField label="Save into variable" value={step.into} onChange={into => onChange({ ...step, into })} />
    </>
    case 'read_column': case 'foreach_row': return <>
      <TextField label="Workbook alias" value={step.workbook} onChange={workbook => onChange({ ...step, workbook })} />
      {step.action === 'read_column' && <ValueField label="Column" value={step.column} onChange={column => onChange({ ...step, column })} />}
      <ValueField label="Start row" value={step.start} onChange={start => onChange({ ...step, start })} />
      <ValueField label="End row (Null = last row)" value={step.end} onChange={end => onChange({ ...step, end })} />
      {step.action === 'read_column' ? <TextField label="Save into variable" value={step.into} onChange={into => onChange({ ...step, into })} /> : <TextField label="Row number variable" value={step.item} onChange={item => onChange({ ...step, item })} />}
    </>
    case 'find_row': return <>
      <TextField label="Workbook alias" value={step.workbook} onChange={workbook => onChange({ ...step, workbook })} />
      <ValueField label="Column" value={step.column} onChange={column => onChange({ ...step, column })} />
      <ValueField label="Find value (exact match)" value={step.value} onChange={value => onChange({ ...step, value })} />
      <ValueField label="Start row" value={step.start} onChange={start => onChange({ ...step, start })} />
      <TextField label="Save row number into" value={step.into} onChange={into => onChange({ ...step, into })} />
    </>
    case 'append_row': return <>
      <TextField label="Workbook alias" value={step.workbook} onChange={workbook => onChange({ ...step, workbook })} />
      <ValueField label="Values (array expression)" value={step.value} onChange={value => onChange({ ...step, value })} />
      <TextField label="Save row number into (optional)" value={step.into ?? ''} onChange={into => onChange({ ...step, into })} />
    </>
    case 'export_workbook': return <>
      <TextField label="Workbook alias" value={step.workbook} onChange={workbook => onChange({ ...step, workbook })} />
      <TextField label="Output filename" value={step.filename} onChange={filename => onChange({ ...step, filename })} />
      <Dropdown label="Format" value={step.format} options={[{ label: 'Excel (.xlsx)', value: 'xlsx' }, { label: 'Selected worksheet (.csv)', value: 'csv' }]} onValueChange={format => onChange({ ...step, format: format as 'xlsx' | 'csv' })} />
    </>
    case 'export': return <><ValueField label="Data to export" value={step.value} onChange={value => onChange({ ...step, value })} />
      <TextField label="Output filename" value={step.filename} onChange={filename => onChange({ ...step, filename })} />
      <DropdownField label="Format"><Dropdown label="Format" value={step.format} size="md" options={[{ label: 'Excel (.xlsx)', value: 'xlsx' }, { label: 'CSV', value: 'csv' }]}
        onValueChange={format => onChange({ ...step, format: format as 'xlsx' | 'csv' })} /></DropdownField></>
    case 'log': return <ValueField label="Message or variable" value={step.value} onChange={value => onChange({ ...step, value })} />
    case 'confirm': return <ValueField label="Confirmation message" value={step.message} onChange={message => onChange({ ...step, message })} />
  }
}
