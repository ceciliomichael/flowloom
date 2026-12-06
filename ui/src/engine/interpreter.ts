import { display, expression, resolveValue, runCustomScript } from './expressions'
import { validateSteps } from './parser'
import { WorkbookRuntime } from './spreadsheet'
import { abortableDelay, evaluateCondition, conditionSummary } from './conditions'
import type { DataValue, Dataset, Interaction, Locator, RunLog, Step, Variables, Workflow } from './types'

export interface ExecutionAdapter {
  navigate(url: string, signal: AbortSignal): Promise<void>
  getCurrentUrl?(signal: AbortSignal, timeout?: number): Promise<string>
  browserCommand?(action: 'refresh' | 'go_back' | 'go_forward', signal: AbortSignal): Promise<void>
  pressFocused?(key: string, signal: AbortSignal): Promise<void>
  typeText?(text: string, signal: AbortSignal): Promise<void>
  scrollPage?(pixels: number, signal: AbortSignal): Promise<void>
  interact(step: Interaction, locator: Locator, value: DataValue, signal: AbortSignal): Promise<DataValue>
  confirm(message: string): Promise<boolean>
  exportData(value: DataValue, filename: string, format: 'xlsx' | 'csv'): Promise<void>
  exportWorkbook?(blob: Blob, filename: string, format: 'xlsx' | 'csv'): Promise<void>
}

interface RunOptions {
  workflow: Workflow
  elements: Locator[]
  datasets: Dataset[]
  adapter: ExecutionAdapter
  signal: AbortSignal
  onLog: (log: RunLog) => void
  onStep: (path: string, variables: Variables) => void
  beforeStep?: (path: string) => Promise<void>
}

export async function runWorkflow(options: RunOptions): Promise<Variables> {
  const { workflow, elements, datasets, adapter, signal, onLog, onStep } = options
  const steps = validateSteps(workflow.steps)
  const variables: Variables = Object.create(null)
  let count = 0
  const log = (level: RunLog['level'], message: string) => onLog({ time: new Date().toISOString(), level, message })
  const books = new WorkbookRuntime()
  const functions = {
    cell: ([alias, column, row, sheet]: DataValue[]) => books.cell(display(alias), column, row, sheet == null ? undefined : display(sheet)),
  }
  const value = (input: Parameters<typeof resolveValue>[0]) => resolveValue(input, variables, functions)
  const evaluate = (input: string) => expression(input, variables, functions)
  const test = (condition: import('./types').Condition, timeout?: number) => evaluateCondition(condition, {
    expression: evaluate, value,
    url: async () => {
      if (!adapter.getCurrentUrl) throw new Error('Current URL is unavailable without a browser tab')
      return adapter.getCurrentUrl(signal, timeout)
    },
    exists: async target => {
      const locator = elements.find(item => item.id === target)
      if (!locator) throw new Error('Unknown captured element: ' + target)
      return await adapter.interact({ action: 'read', target, mode: 'exists', into: 'exists' }, locator, null, signal) === true
    },
  })
  function datasetByName(name: string) {
    const dataset = datasets.find(item => item.id === name || item.name === name)
    if (!dataset) throw new Error('Dataset not loaded: ' + name)
    return dataset
  }
  const check = () => {
    signal.throwIfAborted()
    if (++count > 20000) throw new Error('Execution exceeded 20,000 steps')
  }

  type Flow = 'break' | 'continue' | 'stop' | undefined
  async function execute(list: Step[], prefix = ''): Promise<Flow> {
    const labels = new Map<string, number>()
    list.forEach((step, index) => {
      if (step.action === 'label') labels.set(step.name, index)
    })
    for (let i = 0; i < list.length; i++) {
      check()
      const step = list[i]
      const path = prefix + (i + 1)
      onStep(path, { ...variables })
      await options.beforeStep?.(path)
      signal.throwIfAborted()
      log('info', path + ' · ' + step.action)
      let flow: Flow
      try {
        switch (step.action) {
          case 'navigate': await adapter.navigate(display(value(step.url)), signal); break
          case 'get_url': {
            if (!adapter.getCurrentUrl) throw new Error('Current URL is unavailable without a browser tab')
            variables[step.into] = await adapter.getCurrentUrl(signal)
            break
          }
          case 'refresh': case 'go_back': case 'go_forward':
            if (!adapter.browserCommand) throw new Error('Browser action is unavailable')
            await adapter.browserCommand(step.action, signal)
            break
          case 'press_focused':
            if (!adapter.pressFocused) throw new Error('Focused keyboard action is unavailable')
            await adapter.pressFocused(display(value(step.value)), signal)
            break
          case 'type_text':
            if (!adapter.typeText) throw new Error('Focused typing is unavailable')
            await adapter.typeText(display(value(step.value)), signal)
            break
          case 'scroll_page':
            if (!adapter.scrollPage) throw new Error('Page scrolling is unavailable')
            await adapter.scrollPage(step.pixels, signal)
            break
          case 'delay': await abortableDelay(step.milliseconds, signal); break
          case 'wait_url': {
            const deadline = Date.now() + step.timeout
            while (!await test(step.condition, Math.max(0, deadline - Date.now()))) {
              if (Date.now() >= deadline) throw new Error('Timed out waiting for URL')
              await abortableDelay(Math.min(200, Math.max(0, deadline - Date.now())), signal)
            }
            break
          }
          case 'append_variable': {
            const previous = Object.hasOwn(variables, step.into) ? variables[step.into] : []
            if (!Array.isArray(previous)) throw new Error('Append requires a list variable')
            variables[step.into] = [...previous, value(step.value)]
            break
          }
          case 'compare': variables[step.into] = await test(step.condition); break
          case 'break': case 'continue': case 'stop': flow = step.action; break
          case 'label': case 'comment': break
          case 'goto': {
            const destination = labels.get(step.label)
            if (destination === undefined) throw new Error('Unknown label: ' + step.label)
            i = destination - 1
            break
          }
          case 'click': case 'double_click': case 'hover': case 'scroll_to': case 'clear_field': case 'fill': case 'select': case 'check': case 'press': case 'read': case 'wait': {
            const locator = elements.find(item => item.id === step.target)
            if (!locator) throw new Error('Unknown captured element: ' + step.target)
            const output = await adapter.interact(step, locator, 'value' in step ? value(step.value) : null, signal)
            if (step.action === 'read') variables[step.into] = output
            break
          }
          case 'set': variables[step.into] = value(step.value); break
          case 'script': {
            const output = runCustomScript(step.code, variables, functions)
            if (step.into) variables[step.into] = output
            break
          }
          case 'if':
            if (await test(step.condition)) flow = await execute(step.then, path + '.then.')
            else flow = await execute(step.else, path + '.else.')
            break
          case 'foreach': case 'foreach_row': case 'repeat': {
            const items = step.action === 'foreach' ? evaluate(step.source) : step.action === 'repeat'
              ? Array.from({ length: step.times }, (_, i) => i + 1) : books.rowNumbers(step.workbook, value(step.start), value(step.end))
            if (!Array.isArray(items)) throw new Error('For each source must be an array')
            const previous = variables[step.item]
            const hadPrevious = Object.hasOwn(variables, step.item)
            try {
              for (let row = 0; row < items.length; row++) {
                check()
                variables[step.item] = items[row]
                const outcome = await execute(step.body, path + '[' + (row + 1) + '].')
                if (outcome === 'stop') { flow = outcome; break }
                if (outcome === 'break') break
              }
            } finally {
              if (hadPrevious) variables[step.item] = previous
              else delete variables[step.item]
            }
            break
          }
          case 'while': {
            let iterations = 0
            while (await test(step.condition)) {
              check()
              if (iterations >= step.limit) throw new Error('While loop reached its iteration limit')
              const outcome = await execute(step.body, path + '[' + (++iterations) + '].')
              if (outcome === 'stop') { flow = outcome; break }
              if (outcome === 'break') break
            }
            break
          }
          case 'import': {
            const dataset = datasets.find(item => item.name === step.dataset || item.id === step.dataset)
            if (!dataset) throw new Error('Dataset not loaded: ' + step.dataset)
            variables[step.into] = dataset.rows
            break
          }
          case 'open_workbook': await books.open(step.workbook, datasetByName(step.dataset)); break
          case 'select_sheet': books.select(step.workbook, step.sheet); break
          case 'read_cell': variables[step.into] = books.cell(step.workbook, value(step.column), value(step.row)); break
          case 'read_range': variables[step.into] = books.range(step.workbook, value(step.range)); break
          case 'read_column': variables[step.into] = books.column(step.workbook, value(step.column), value(step.start), value(step.end)); break
          case 'find_row': variables[step.into] = books.find(step.workbook, value(step.column), value(step.value), value(step.start)); break
          case 'write_cell': books.write(step.workbook, value(step.column), value(step.row), value(step.value)); break
          case 'append_row': {
            const row = books.append(step.workbook, value(step.value))
            if (step.into) variables[step.into] = row
            break
          }
          case 'export_workbook': {
            if (!adapter.exportWorkbook) throw new Error('Workbook export is not available')
            const blob = await books.export(step.workbook, step.format)
            signal.throwIfAborted()
            await adapter.exportWorkbook(blob, step.filename, step.format)
            break
          }
          case 'export': await adapter.exportData(value(step.value), step.filename, step.format); break
          case 'log': log('info', display(value(step.value)).slice(0, 2000)); break
          case 'assert':
            if (!await test(step.condition)) throw new Error('Assertion failed: ' + conditionSummary(step.condition))
            break
          case 'confirm':
            if (!await adapter.confirm(display(value(step.message)))) throw new Error('User declined confirmation')
            break
        }
        signal.throwIfAborted()
        onStep(path, { ...variables })
        log('success', path + ' · completed')
        if (flow) return flow
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error)
        if (signal.aborted) throw signal.reason
        throw new Error(path + ' (' + step.action + '): ' + message, { cause: error })
      }
    }
  }

  const outcome = await execute(steps)
  if (outcome === 'break' || outcome === 'continue') throw new Error('Loop control must be inside a loop')
  return { ...variables }
}
