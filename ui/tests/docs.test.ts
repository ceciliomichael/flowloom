import assert from 'node:assert/strict'
import { readFile, readdir, stat } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { test } from 'node:test'
import { parse } from 'yaml'
import { parseWorkflow, validateSteps } from '../src/engine/parser'
import { actions } from '../src/engine/types'

async function markdownFiles(directory: string): Promise<string[]> {
  const files: string[] = []
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name)
    if (entry.isDirectory()) files.push(...await markdownFiles(path))
    else if (entry.name.endsWith('.md')) files.push(path)
  }
  return files
}

test('scripting documentation links resolve and every YAML example validates', async () => {
  const root = resolve('../docs')
  const files = await markdownFiles(root)
  const content: string[] = []
  let examples = 0
  for (const file of files) {
    const source = await readFile(file, 'utf8')
    content.push(source)
    for (const match of source.matchAll(/\]\(([^)#]+\.md)(?:#[^)]+)?\)/g)) {
      assert.ok((await stat(resolve(dirname(file), match[1]))).isFile(), file + ': ' + match[1])
    }
    for (const match of source.matchAll(/```yaml\r?\n([\s\S]*?)```/g)) {
      examples++
      const example = match[1]
      try {
        if (/^\s*name:/.test(example)) parseWorkflow(example, 'docs')
        else validateSteps(parse(example))
      } catch (error) {
        throw new Error(file + ': invalid YAML example: ' + example, { cause: error })
      }
    }
  }
  assert.ok(examples >= 10, 'Expected complete workflow and action examples')
  for (const action of actions) assert.ok(content.join('\n').includes('`' + action.value + '`'), 'Undocumented action: ' + action.value)
})
