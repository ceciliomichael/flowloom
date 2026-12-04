export type Store = 'datasets' | 'runs' | 'exports'

let connection: Promise<IDBDatabase> | undefined
function database(): Promise<IDBDatabase> {
  if (!connection) {
    connection = new Promise((resolve, reject) => {
      const request = indexedDB.open('auto-ui-data', 1)
      request.onupgradeneeded = () => {
        const db = request.result
        for (const name of ['datasets', 'runs', 'exports']) {
          if (!db.objectStoreNames.contains(name)) db.createObjectStore(name, { keyPath: 'id' })
        }
      }
      request.onerror = () => reject(request.error)
      request.onsuccess = () => {
        const db = request.result
        db.onversionchange = () => { db.close(); connection = undefined }
        resolve(db)
      }
    })
    connection.catch(() => { connection = undefined })
  }
  return connection
}

async function transaction<T>(name: Store, mode: IDBTransactionMode, operation: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await database()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(name, mode)
    let request: IDBRequest<T>
    try { request = operation(tx.objectStore(name)) }
    catch (error) { tx.abort(); reject(error); return }
    tx.oncomplete = () => resolve(request.result)
    tx.onabort = () => reject(tx.error ?? request.error ?? new Error('Storage transaction aborted'))
    tx.onerror = () => reject(tx.error ?? new Error('Storage transaction failed'))
  })
}

export function getAll<T>(store: Store): Promise<T[]> {
  return transaction(store, 'readonly', object => object.getAll())
}
export function getRecord<T>(store: Store, id: string): Promise<T | undefined> {
  return transaction(store, 'readonly', object => object.get(id))
}
export async function putRecord<T extends { id: string }>(store: Store, record: T): Promise<void> {
  await transaction(store, 'readwrite', object => object.put(record))
}
export async function removeRecord(store: Store, id: string): Promise<void> {
  await transaction(store, 'readwrite', object => object.delete(id))
}
