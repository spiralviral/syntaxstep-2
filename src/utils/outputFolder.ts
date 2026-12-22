export interface OutputFileHandle {
  createWritable(): Promise<{
    write(data: Blob | string | ArrayBuffer): Promise<void>;
    close(): Promise<void>;
    abort?(): Promise<void>;
  }>;
}

export interface OutputDirectoryHandle {
  readonly kind: 'directory';
  readonly name: string;
  getFileHandle(name: string, options: { create: boolean }): Promise<OutputFileHandle>;
  queryPermission?(descriptor: { mode: 'readwrite' }): Promise<PermissionState>;
  requestPermission?(descriptor: { mode: 'readwrite' }): Promise<PermissionState>;
}

interface DirectoryPickerWindow extends Window {
  showDirectoryPicker?: (options: { mode: 'readwrite' }) => Promise<OutputDirectoryHandle>;
}

const DB_NAME = 'schemata-output-folder';
const STORE_NAME = 'handles';
const HANDLE_KEY = 'output-directory';

function openHandleDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE_NAME)) {
        request.result.createObjectStore(STORE_NAME);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Could not open folder preferences.'));
  });
}

async function storeDirectory(handle: OutputDirectoryHandle): Promise<void> {
  const db = await openHandleDatabase();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(handle, HANDLE_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Could not remember the output folder.'));
      tx.onabort = () => reject(tx.error ?? new Error('Could not remember the output folder.'));
    });
  } finally {
    db.close();
  }
}

export async function restoreOutputDirectory(): Promise<OutputDirectoryHandle | null> {
  if (typeof indexedDB === 'undefined') return null;
  try {
    const db = await openHandleDatabase();
    try {
      return await new Promise<OutputDirectoryHandle | null>((resolve, reject) => {
        const request = db.transaction(STORE_NAME, 'readonly').objectStore(STORE_NAME).get(HANDLE_KEY);
        request.onsuccess = () => resolve((request.result as OutputDirectoryHandle | undefined) ?? null);
        request.onerror = () => reject(request.error);
      });
    } finally {
      db.close();
    }
  } catch {
    return null;
  }
}

export function supportsDirectoryPicker(): boolean {
  return typeof (window as DirectoryPickerWindow).showDirectoryPicker === 'function';
}

export async function chooseOutputDirectory(): Promise<OutputDirectoryHandle> {
  const picker = (window as DirectoryPickerWindow).showDirectoryPicker;
  if (!picker) throw new Error('Folder selection is supported in Chrome and Edge on desktop.');
  const handle = await picker.call(window, { mode: 'readwrite' });
  const permission = await handle.requestPermission?.({ mode: 'readwrite' });
  if (permission && permission !== 'granted') {
    throw new Error('Write permission was not granted for that folder.');
  }
  try {
    await storeDirectory(handle);
  } catch {
    // The folder remains available for this session even when IndexedDB cannot persist its handle.
  }
  return handle;
}

export async function writeBlobToDirectory(
  directory: OutputDirectoryHandle,
  fileName: string,
  blob: Blob
): Promise<void> {
  const permission = await directory.queryPermission?.({ mode: 'readwrite' });
  const granted = permission === 'granted'
    ? permission
    : await directory.requestPermission?.({ mode: 'readwrite' });
  if (granted && granted !== 'granted') throw new Error('The output folder permission was denied.');

  const safeName = fileName.replace(/[\\/:*?"<>|]/g, '-').replace(/^\.+/, '') || 'export.bin';
  const handle = await directory.getFileHandle(safeName, { create: true });
  const writable = await handle.createWritable();
  try {
    await writable.write(blob);
    await writable.close();
  } catch (error) {
    await writable.abort?.().catch(() => {});
    throw error;
  }
}

export function downloadBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export async function saveBlobToOutput(
  blob: Blob,
  fileName: string,
  directory: OutputDirectoryHandle | null
): Promise<'folder' | 'downloads'> {
  if (directory) {
    await writeBlobToDirectory(directory, fileName, blob);
    return 'folder';
  }
  downloadBlob(blob, fileName);
  return 'downloads';
}
