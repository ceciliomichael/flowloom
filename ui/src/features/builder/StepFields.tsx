import type { ReactNode } from 'react'
import { Input, Textarea } from '../../components/ui/components/input/Input'
import { Dropdown } from '../../components/ui/components/dropdown/Dropdown'
import type { Dataset, Locator, Step, Value } from '../../engine/types'
import common from '../../components/AppShell.module.css'

function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className={common.field}><span>{label}</span>{children}</label>
}

function DropdownField({ label, children }: { label: string; children: ReactNode }) {
  return <div className={common.field}><span>{label}</span>{children}</div>
}

function TextField({ label, value, onChange, placeholder }: { label: string; value: string; onChange: (value: string) => void; placeholder?: string }) {
  return <Field label={label}><Input size="sm" value={value} onValueChange={onChange} placeholder={placeholder} /></Field>
}

function ValueField({ label, value, onChange }: { label: string; value: Value; onChange: (value: Value) => void }) {
  const mode = value === null ? 'null' : typeof value === 'boolean' ? 'boolean' : typeof value === 'number' ? 'number'
    : value.startsWith('=') && !value.startsWith('==') ? 'expression' : 'text'
  return <div className={common.field}>
    <span>{label}</span>
    <Dropdown label={label + ' type'} size="sm" value={mode} onValueChange={next => {
      switch (next) {
        case 'expression': onChange('='); break
        case 'number': onChange(0); break
        case 'boolean': onChange(true); break
        case 'null': onChange(null); break
        default: onChange(''); break
      }
    }} options={[{ label: 'Text', value: 'text' }, { label: 'Expression / variable', value: 'expression' }, { label: 'Number', value: 'number' }, { label: 'Boolean', value: 'boolean' }, { label: 'Null', value: 'null' }]} />
    {mode === 'boolean' ? <Dropdown label={label} size="sm" value={String(value)} options={[{ label: 'True', value: 'true' }, { label: 'False', value: 'false' }]} onValueChange={next => onChange(next === 'true')} />
      : mode === 'number' ? <Input aria-label={label} size="sm" type="number" value={String(value)} onValueChange={next => onChange(Number(next))} />
      : mode === 'null' ? null
      : <Input aria-label={label} size="sm" value={mode === 'expression' ? String(value).slice(1) : String(value).replace(/^==/, '=')}
        placeholder={mode === 'expression' ? 'row.UserPrincipalName' : 'Enter text'}
        onValueChange={next => onChange(mode === 'expression' ? '=' + next : next.startsWith('=') ? '=' + next : next)} />}
  </div>
}

export function StepFields({ step, onChange, elements, datasets, fixedTarget = false }: {
  step: Step; onChange: (step: Step) => void; elements: Locator[]; datasets: Dataset[]; fixedTarget?: boolean
}) {
  const target = !fixedTarget && 'target' in step ? <DropdownField label="Captured element">
    <Dropdown label="Captured element" size="sm" value={step.target} placeholder="Select an element"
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
      <DropdownField label="Read operation"><Dropdown label="Read operation" size="sm" value={step.mode}
        options={[{ value: 'text', label: 'Get text content' }, { value: 'value', label: 'Get field value' }, { value: 'attribute', label: 'Get attribute' },
          { value: 'checked', label: 'Get checked state' }, { value: 'exists', label: 'Check existence' }, { value: 'table', label: 'Extract table rows' }]}
        onValueChange={mode => onChange({ ...step, mode: mode as typeof step.mode })} /></DropdownField>
      {step.mode === 'attribute' && <TextField label="Attribute name" value={step.attribute ?? ''} onChange={attribute => onChange({ ...step, attribute })} placeholder="href" />}
      <TextField label="Save into variable" value={step.into} onChange={into => onChange({ ...step, into })} /></>
    case 'wait': return <>{target}<Field label="Timeout (milliseconds)">
      <Input size="sm" type="number" min={0} max={120000} value={step.timeout} onValueChange={next => onChange({ ...step, timeout: Number(next) })} />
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
      {datasets.length > 0 && <Dropdown label="Choose loaded dataset" size="sm" value={datasets.some(item => item.name === step.dataset) ? step.dataset : ''} placeholder="Choose a loaded file"
        options={datasets.map(item => ({ value: item.name, label: item.name }))} onValueChange={dataset => onChange({ ...step, dataset })} />}
      <TextField label="Save rows into variable" value={step.into} onChange={into => onChange({ ...step, into })} /></>
    case 'export': return <><ValueField label="Data to export" value={step.value} onChange={value => onChange({ ...step, value })} />
      <TextField label="Output filename" value={step.filename} onChange={filename => onChange({ ...step, filename })} />
      <DropdownField label="Format"><Dropdown label="Format" value={step.format} size="sm" options={[{ label: 'Excel (.xlsx)', value: 'xlsx' }, { label: 'CSV', value: 'csv' }]}
        onValueChange={format => onChange({ ...step, format: format as 'xlsx' | 'csv' })} /></DropdownField></>
    case 'log': return <ValueField label="Message or variable" value={step.value} onChange={value => onChange({ ...step, value })} />
    case 'confirm': return <ValueField label="Confirmation message" value={step.message} onChange={message => onChange({ ...step, message })} />
  }
}
