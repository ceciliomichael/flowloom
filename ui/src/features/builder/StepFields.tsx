import type { ReactNode } from 'react'
import { FiMousePointer } from 'react-icons/fi'
import { Button } from '../../components/ui/components/button/Button'
import { Input, Textarea } from '../../components/ui/components/input/Input'
import { Dropdown } from '../../components/ui/components/dropdown/Dropdown'
import type { Dataset, Interaction, Locator, Step } from '../../engine/types'
import { ValueSourceField as ValueField } from './ValueSourceField'
import { ConditionField } from './ConditionField'
import { listOptions, useBuilderScope } from './scope'
import common from '../../components/AppShell.module.css'
import s from './WorkflowEditor.module.css'

function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className={common.field}><span>{label}</span>{children}</label>
}

function DropdownField({ label, children }: { label: string; children: ReactNode }) {
  return <div className={common.field}><span>{label}</span>{children}</div>
}

function TextField({ label, value, onChange, placeholder }: { label: string; value: string; onChange: (value: string) => void; placeholder?: string }) {
  return <Field label={label}><Input size="md" value={value} onValueChange={onChange} placeholder={placeholder} /></Field>
}

function WorkbookField({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const { books } = useBuilderScope()
  return <>{books.length ? <DropdownField label="Opened workbook"><Dropdown label="Opened workbook" value={value}
    options={[...books.map(book => ({ value: book.alias, label: (book.dataset?.name ?? 'Workbook') + ' · ' + book.alias })),
      ...(!books.some(book => book.alias === value) && value ? [{ value, label: value + ' (not opened yet)' }] : [])]}
    onValueChange={onChange} /></DropdownField> : <TextField label="Workbook alias" value={value} onChange={onChange} />}
  </>;
}

function KeyField({ value, onChange }: { value: import('../../engine/types').Value; onChange: (value: import('../../engine/types').Value) => void }) {
  const keys = ['Enter', 'Tab', 'Shift+Tab', 'Escape', 'Space', 'Ctrl+A', 'Backspace', 'Delete', 'Home', 'End', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'PageUp', 'PageDown']
  return <><DropdownField label="Common key"><Dropdown label="Common key" value={typeof value === 'string' ? value : ''} placeholder="Choose a key" options={keys.map(key => ({ value: key, label: key }))} onValueChange={onChange} /></DropdownField>
    <ValueField label="Key" value={value} onChange={onChange} /></>
}


export function StepFields({ step, onChange, elements, datasets, fixedTarget = false, onPickStep, disabled, labels = [] }: {
  step: Step; onChange: (step: Step) => void; elements: Locator[]; datasets: Dataset[]; fixedTarget?: boolean; onPickStep?: (step: Interaction) => void; disabled?: boolean
  labels?: string[]
}) {
  const scope = useBuilderScope()
  const lists = listOptions(scope)
  const target = !fixedTarget && 'target' in step ? <DropdownField label="Captured element">
    <div className={s.targetRow}><Dropdown label="Captured element" size="md" value={step.target} placeholder="Select an element"
      options={[...(!elements.some(item => item.id === step.target) && step.target ? [{ value: step.target, label: step.target + ' (missing)' }] : []),
        ...elements.map(item => ({ value: item.id, label: item.name + ' · ' + item.id }))]}
      onValueChange={value => onChange({ ...step, target: value })} />
      {onPickStep && <Button aria-label="Pick element for this step" size="md" variant="secondary" leadingIcon={<FiMousePointer />} disabled={disabled} onClick={() => onPickStep(step)}>Pick</Button>}
    </div>
  </DropdownField> : null
  switch (step.action) {
    case 'label': return <><TextField label="Label name" value={step.name} onChange={name => onChange({ ...step, name })} /><p className={common.muted}>A named destination in this action list.</p></>
    case 'goto': return <><Dropdown label="Destination label" value={step.label} placeholder="Choose a label"
      options={labels.map(name => ({ value: name, label: name }))} onValueChange={label => onChange({ ...step, label })} />
      <p className={common.muted}>Jump to a label in the same branch or loop body. Create a label first.</p></>
    case 'comment': return <Field label="Comment"><Textarea rows={2} value={step.text} onValueChange={text => onChange({ ...step, text })} /></Field>
    case 'navigate': return <ValueField label="Page URL (absolute or relative)" value={step.url} onChange={url => onChange({ ...step, url })} />
    case 'get_url': return <>
      <TextField label="Save URL into variable" value={step.into} onChange={into => onChange({ ...step, into })} />
      <p className={common.muted}>Reads the current workflow tab's URL. No captured element is needed.</p>
    </>
    case 'refresh': return <p className={common.muted}>Reload the current workflow tab and wait for the page to load.</p>
    case 'go_back': return <p className={common.muted}>Go back in the current workflow tab's history.</p>
    case 'go_forward': return <p className={common.muted}>Go forward in the current workflow tab's history.</p>
    case 'press_focused': return <><KeyField value={step.value} onChange={value => onChange({ ...step, value })} /><p className={common.muted}>Send the key to the currently focused control in the main page. No captured element required.</p></>
    case 'type_text': return <><ValueField label="Text to type" value={step.value} onChange={value => onChange({ ...step, value })} /><p className={common.muted}>Insert text at the caret in the focused text input or textarea.</p></>
    case 'scroll_page': return <Field label="Vertical pixels (negative = up)"><Input type="number" min={-100000} max={100000} value={step.pixels} onValueChange={next => onChange({ ...step, pixels: Number(next) })} /></Field>
    case 'delay': return <Field label="Delay (milliseconds)"><Input type="number" min={0} max={120000} value={step.milliseconds} onValueChange={next => onChange({ ...step, milliseconds: Number(next) })} /></Field>
    case 'wait_url': return <><ConditionField condition={step.condition} elements={elements} urlOnly onChange={condition => onChange({ ...step, condition })} />
      <Field label="Timeout (milliseconds)"><Input type="number" min={0} max={120000} value={step.timeout} onValueChange={next => onChange({ ...step, timeout: Number(next) })} /></Field></>
    case 'repeat': return <><Field label="Number of repetitions"><Input type="number" min={0} max={10000} value={step.times} onValueChange={next => onChange({ ...step, times: Number(next) })} /></Field><TextField label="Iteration variable" value={step.item} onChange={item => onChange({ ...step, item })} /></>
    case 'while': return <><ConditionField condition={step.condition} elements={elements} onChange={condition => onChange({ ...step, condition })} /><Field label="Maximum iterations"><Input type="number" min={1} max={10000} value={step.limit} onValueChange={next => onChange({ ...step, limit: Number(next) })} /></Field></>
    case 'break': return <p className={common.muted}>Exit the nearest loop and continue with the actions after it.</p>
    case 'continue': return <p className={common.muted}>Skip the remaining actions in this iteration and start the next one.</p>
    case 'stop': return <p className={common.muted}>Finish the workflow successfully without running any further actions.</p>
    case 'append_variable': return <><TextField label="List variable" value={step.into} onChange={into => onChange({ ...step, into })} />
      {!!scope.variables.some(item => item.kind === 'list') && <Dropdown label="Choose list" value={step.into} options={scope.variables.filter(item => item.kind === 'list').map(item => ({ value: item.name, label: item.name }))} onValueChange={into => onChange({ ...step, into })} />}
      <ValueField label="Item to append" value={step.value} onChange={value => onChange({ ...step, value })} /><p className={common.muted}>Creates a list if the variable does not exist yet.</p></>
    case 'compare': return <><ConditionField condition={step.condition} elements={elements} onChange={condition => onChange({ ...step, condition })} /><TextField label="Save true or false into variable" value={step.into} onChange={into => onChange({ ...step, into })} /></>
    case 'click': case 'double_click': case 'hover': case 'scroll_to': case 'clear_field': return target
    case 'press': return <>{target}<KeyField value={step.value} onChange={value => onChange({ ...step, value })} /></>
    case 'fill': case 'select': case 'check':
      return <>{target}<ValueField label="Value" value={step.value} onChange={value => onChange({ ...step, value })} /></>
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
    case 'if': case 'assert': return <ConditionField condition={step.condition} elements={elements} onChange={condition => onChange({ ...step, condition })} />
    case 'foreach': return <>{!!lists.length && <DropdownField label="Loop through"><Dropdown label="Loop through" value={step.source} options={lists} placeholder="Choose a list or dataset column" onValueChange={source => onChange({ ...step, source })} /></DropdownField>}
      {!lists.some(item => item.value === step.source) && <TextField label="Array expression (advanced)" value={step.source} onChange={source => onChange({ ...step, source })} placeholder="rows" />}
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
      <WorkbookField value={step.workbook} onChange={workbook => onChange({ ...step, workbook })} />
      <TextField label="Worksheet name" value={step.sheet} onChange={sheet => onChange({ ...step, sheet })} />
      {!!scope.books.find(book => book.alias === step.workbook)?.dataset?.sheets?.length && <Dropdown label="Choose worksheet" value={step.sheet} options={(scope.books.find(book => book.alias === step.workbook)?.dataset?.sheets ?? []).map(sheet => ({ value: sheet.name, label: sheet.name }))} onValueChange={sheet => onChange({ ...step, sheet })} />}
    </>
    case 'read_cell': case 'write_cell': return <>
      <WorkbookField value={step.workbook} onChange={workbook => onChange({ ...step, workbook })} />
      <ValueField label="Column (letter, number or header)" value={step.column} onChange={column => onChange({ ...step, column })} />
      <ValueField label="Row number" value={step.row} onChange={row => onChange({ ...step, row })} />
      {step.action === 'read_cell' ? <TextField label="Save into variable" value={step.into} onChange={into => onChange({ ...step, into })} /> : <ValueField label="Value" value={step.value} onChange={value => onChange({ ...step, value })} />}
    </>
    case 'read_range': return <>
      <WorkbookField value={step.workbook} onChange={workbook => onChange({ ...step, workbook })} />
      <ValueField label="Range (e.g. A1:C10)" value={step.range} onChange={range => onChange({ ...step, range })} />
      <TextField label="Save into variable" value={step.into} onChange={into => onChange({ ...step, into })} />
    </>
    case 'read_column': case 'foreach_row': return <>
      <WorkbookField value={step.workbook} onChange={workbook => onChange({ ...step, workbook })} />
      {step.action === 'read_column' && <ValueField label="Column" value={step.column} onChange={column => onChange({ ...step, column })} />}
      <ValueField label="Start row" value={step.start} onChange={start => onChange({ ...step, start })} />
      <ValueField label="End row (Null = last row)" value={step.end} onChange={end => onChange({ ...step, end })} />
      {step.action === 'read_column' ? <TextField label="Save into variable" value={step.into} onChange={into => onChange({ ...step, into })} /> : <TextField label="Row number variable" value={step.item} onChange={item => onChange({ ...step, item })} />}
    </>
    case 'find_row': return <>
      <WorkbookField value={step.workbook} onChange={workbook => onChange({ ...step, workbook })} />
      <ValueField label="Column" value={step.column} onChange={column => onChange({ ...step, column })} />
      <ValueField label="Find value (exact match)" value={step.value} onChange={value => onChange({ ...step, value })} />
      <ValueField label="Start row" value={step.start} onChange={start => onChange({ ...step, start })} />
      <TextField label="Save row number into" value={step.into} onChange={into => onChange({ ...step, into })} />
    </>
    case 'append_row': return <>
      <WorkbookField value={step.workbook} onChange={workbook => onChange({ ...step, workbook })} />
      <ValueField label="Row values (list)" value={step.value} onChange={value => onChange({ ...step, value })} />
      <TextField label="Save row number into (optional)" value={step.into ?? ''} onChange={into => onChange({ ...step, into })} />
    </>
    case 'export_workbook': return <>
      <WorkbookField value={step.workbook} onChange={workbook => onChange({ ...step, workbook })} />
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
