import { FiPlus, FiTrash2 } from 'react-icons/fi'
import { Button, IconButton } from '../../components/ui/components/button/Button'
import { Tooltip } from '../../components/ui/components/tooltip/Tooltip'
import { Input } from '../../components/ui/components/input/Input'
import { Dropdown } from '../../components/ui/components/dropdown/Dropdown'
import type { Value } from '../../engine/types'
import common from '../../components/AppShell.module.css'

export function ListValueField({ items, onChange }: { items: Value[]; onChange: (value: Value) => void }) {
  const update = (next: Value[]) => onChange('=' + JSON.stringify(next))
  return <div className={common.compact}>
    {!items.length && <p className={common.muted}>Empty list. Add items now or use Append to list during execution.</p>}
    {items.map((item, index) => <div className={common.row} key={index}>
      <div className={common.grow + ' ' + common.compact}>
        <Dropdown label={'Item ' + (index + 1) + ' type'} value={item === null ? 'null' : typeof item}
          options={[{ value: 'string', label: 'Text' }, { value: 'number', label: 'Number' }, { value: 'boolean', label: 'Boolean' }, { value: 'null', label: 'Empty' }]}
          onValueChange={kind => update(items.map((value, i) => i !== index ? value : kind === 'number' ? 0 : kind === 'boolean' ? true : kind === 'null' ? null : ''))} />
        {item !== null && (typeof item === 'boolean' ? <Dropdown label={'Item ' + (index + 1)} value={String(item)} options={[{ value: 'true', label: 'True' }, { value: 'false', label: 'False' }]} onValueChange={value => update(items.map((old, i) => i === index ? value === 'true' : old))} />
          : <Input aria-label={'Item ' + (index + 1)} type={typeof item === 'number' ? 'number' : 'text'} value={String(item)} onValueChange={value => update(items.map((old, i) => i === index ? typeof item === 'number' ? Number(value) : value : old))} />)}
      </div>
      <Tooltip content="Remove list item"><IconButton label={'Remove item ' + (index + 1)} variant="ghost" onClick={() => update(items.filter((_, i) => i !== index))}><FiTrash2 /></IconButton></Tooltip>
    </div>)}
    <Button size="sm" variant="secondary" leadingIcon={<FiPlus />} onClick={() => update([...items, ''])}>Add list item</Button>
  </div>
}
