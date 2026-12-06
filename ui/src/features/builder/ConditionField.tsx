import { Dropdown } from '../../components/ui/components/dropdown/Dropdown'
import { Input } from '../../components/ui/components/input/Input'
import type { Comparison, Condition, Locator } from '../../engine/types'
import { ValueSourceField } from './ValueSourceField'
import common from '../../components/AppShell.module.css'

const comparisons: { value: Comparison; label: string }[] = [
  { value: 'equals', label: 'Equals' }, { value: 'not_equals', label: 'Does not equal' },
  { value: 'contains', label: 'Contains' }, { value: 'not_contains', label: 'Does not contain' },
  { value: 'starts_with', label: 'Starts with' }, { value: 'ends_with', label: 'Ends with' },
  { value: 'greater', label: 'Greater than' }, { value: 'less', label: 'Less than' },
  { value: 'empty', label: 'Is empty' }, { value: 'not_empty', label: 'Is not empty' },
]

export function ConditionField({ condition, onChange, elements, urlOnly = false }: {
  condition: Condition; onChange: (condition: Condition) => void; elements: Locator[]; urlOnly?: boolean
}) {
  const source = typeof condition === 'string' ? 'expression' : condition.source
  const options = [
    { value: 'domain', label: 'Website domain' }, { value: 'url', label: 'Current page URL' },
    ...(!urlOnly ? [{ value: 'value', label: 'Compare values (variable, Excel cell, text)' }, { value: 'element', label: 'Element existence' }, { value: 'expression', label: 'Custom expression' }] : []),
  ]
  return <div className={common.stack}>
    <div className={common.field}><span>Check</span>
      <Dropdown label="Condition source" value={source} options={options} onValueChange={next => {
        if (next === 'expression') onChange('true')
        else if (next === 'element') onChange({ source: 'element', target: elements[0]?.id ?? '', operator: 'exists' })
        else if (next === 'value') onChange({ source: 'value', left: '', operator: 'equals', right: '' })
        else if (next === 'url' || next === 'domain') onChange({ source: next, operator: 'equals', right: '' })
      }} />
    </div>
    {typeof condition === 'string' ? <label className={common.field}><span>Condition expression (advanced)</span>
      <Input value={condition} placeholder="found == upn" onValueChange={onChange} />
    </label> : condition.source === 'element' ? <>
      <div className={common.field}><span>Captured element</span><Dropdown label="Condition element" value={condition.target} placeholder="Select a captured element" options={elements.map(item => ({ value: item.id, label: item.name + ' · ' + item.id }))} onValueChange={target => onChange({ ...condition, target })} /></div>
      <div className={common.field}><span>Comparison</span><Dropdown label="Condition comparison" value={condition.operator} options={[{ value: 'exists', label: 'Exists' }, { value: 'missing', label: 'Does not exist' }]} onValueChange={operator => onChange({ ...condition, operator: operator as 'exists' | 'missing' })} /></div>
      <p className={common.muted}>Capture the element once in Elements. An inaccessible page or ambiguous locator is an error, not a missing element.</p>
    </> : <>
      {condition.source === 'value' && <ValueSourceField label="Left value" value={condition.left ?? null} onChange={left => onChange({ ...condition, left })} />}
      <div className={common.field}><span>Comparison</span><Dropdown label="Condition comparison" value={condition.operator}
        options={comparisons.filter(item => condition.source === 'value' || !['greater', 'less', 'empty', 'not_empty'].includes(item.value))}
        onValueChange={next => {
          const operator = next as Comparison
          const { right, ...rest } = condition
          onChange({ ...rest, operator, ...(['empty', 'not_empty'].includes(operator) ? {} : { right: right ?? '' }) })
        }} /></div>
      {!['empty', 'not_empty'].includes(condition.operator) && <ValueSourceField label="Expected value" value={condition.right ?? ''} onChange={right => onChange({ ...condition, right })} />}
      {condition.source === 'domain' && <p className={common.muted}>Enter a hostname such as example.com, without https:// or a path. Equals checks the exact hostname.</p>}
    </>}
  </div>
}
