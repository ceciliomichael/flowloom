import { display, expression, resolveValue, runCustomScript } from './expressions'
import { validateSteps } from './parser'
import { WorkbookRuntime } from './spreadsheet'
import type { DataValue, Dataset, Interaction, Locator, RunLog, Step, Variables, Workflow } from './types'

export interface ExecutionAdapter {
  navigate(url: string, signal: AbortSignal): Promise<void>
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
  function datasetByName(name: string) {
    const dataset = datasets.find(item => item.id === name || item.name === name)
    if (!dataset) throw new Error('Dataset not loaded: ' + name)
    return dataset
  }
  const check = () => {
    signal.throwIfAborted()
    if (++count > 20000) throw new Error('Execution exceeded 20,000 steps')
  }

  async function execute(list: Step[], prefix = ''): Promise<void> {
    for (let i = 0; i < list.length; i++) {
      check()
      const step = list[i]
      const path = prefix + (i + 1)
      onStep(path, { ...variables })
      await options.beforeStep?.(path)
      signal.throwIfAborted()
      log('info', path + ' · ' + step.action)
      try {
        switch (step.action) {
          case 'navigate': await adapter.navigate(display(value(step.url)), signal); break
          case 'click': case 'fill': case 'select': case 'check': case 'press': case 'read': case 'wait': {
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
            if (evaluate(step.condition)) await execute(step.then, path + '.then.')
            else await execute(step.else, path + '.else.')
            break
          case 'foreach': case 'foreach_row': {
            const items = step.action === 'foreach' ? evaluate(step.source) : books.rowNumbers(step.workbook, value(step.start), value(step.end))
            if (!Array.isArray(items)) throw new Error('For each source must be an array')
            const previous = variables[step.item]
            const hadPrevious = Object.hasOwn(variables, step.item)
            try {
              for (let row = 0; row < items.length; row++) {
                check()
                variables[step.item] = items[row]
                await execute(step.body, path + '[' + (row + 1) + '].')
              }
            } finally {
              if (hadPrevious) variables[step.item] = previous
              else delete variables[step.item]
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
            if (!evaluate(step.condition)) throw new Error('Assertion failed: ' + step.condition)
            break
          case 'confirm':
            if (!await adapter.confirm(display(value(step.message)))) throw new Error('User declined confirmation')
            break
        }
        signal.throwIfAborted()
        onStep(path, { ...variables })
        log('success', path + ' · completed')
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error)
        if (signal.aborted) throw signal.reason
        throw new Error(path + ' (' + step.action + '): ' + message, { cause: error })
      }
    }
  }

  await execute(steps)
  return { ...variables }
}
