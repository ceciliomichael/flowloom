import { useEffect, useState } from 'react'
import type { Dataset } from '../../engine/types'
import { loadDatasets, saveDataset, deleteDataset } from '../../storage/datasets'

export function useDatasets(onError: (message: string) => void) {
  const [datasets, setDatasets] = useState<Dataset[]>([])
  useEffect(() => {
    let active = true
    void loadDatasets().then(value => { if (active) setDatasets(value) })
      .catch(error => { if (active) onError(String(error)) })
    return () => { active = false }
  }, [onError])

  async function save(dataset: Dataset) {
    const saved = await saveDataset(dataset)
    setDatasets(previous => [...previous.filter(item => item.id !== saved.id && item.name !== saved.name), saved])
    return saved
  }
  async function remove(id: string) {
    await deleteDataset(id)
    setDatasets(previous => previous.filter(item => item.id !== id))
  }
  return { datasets, save, remove }
}
