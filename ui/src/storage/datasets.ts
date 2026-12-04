import type { Dataset } from '../engine/types'
import { getAll, putRecord, removeRecord } from './database'

export const loadDatasets = () => getAll<Dataset>('datasets')

export async function saveDataset(dataset: Dataset): Promise<Dataset> {
  const existing = (await loadDatasets()).find(item => item.name === dataset.name)
  const next = existing ? { ...dataset, id: existing.id } : dataset
  await putRecord('datasets', next)
  return next
}

export const deleteDataset = (id: string) => removeRecord('datasets', id)
