import { useCallback, useEffect, useRef, useState } from 'react';
import {
  OutputDirectoryHandle,
  chooseOutputDirectory,
  restoreOutputDirectory,
  saveBlobToOutput,
  supportsDirectoryPicker,
} from '../utils/outputFolder';

export function useOutputFolder() {
  const [directory, setDirectory] = useState<OutputDirectoryHandle | null>(null);
  const [isRestoring, setIsRestoring] = useState(true);
  const directoryRef = useRef<OutputDirectoryHandle | null>(null);
  const generationRef = useRef(0);
  const restorePromiseRef = useRef<Promise<void>>(Promise.resolve());
  const selectionPromiseRef = useRef<Promise<OutputDirectoryHandle> | null>(null);

  useEffect(() => {
    let active = true;
    const generation = ++generationRef.current;
    const restore = restoreOutputDirectory()
      .then((handle) => {
        // Ignore an older restore if the user selected a folder in the meantime.
        if (active && generationRef.current === generation) {
          directoryRef.current = handle;
          setDirectory(handle);
        }
      })
      .catch(() => {
        // A missing or inaccessible remembered folder falls back to Downloads.
      })
      .finally(() => {
        if (active) setIsRestoring(false);
      });

    restorePromiseRef.current = restore;
    return () => {
      active = false;
    };
  }, []);

  const chooseFolder = useCallback(async () => {
    const selection = chooseOutputDirectory().then((handle) => {
      generationRef.current += 1;
      directoryRef.current = handle;
      setDirectory(handle);
      setIsRestoring(false);
      return handle;
    });
    selectionPromiseRef.current = selection;
    try {
      const handle = await selection;
      return handle.name;
    } finally {
      if (selectionPromiseRef.current === selection) {
        selectionPromiseRef.current = null;
      }
    }
  }, []);

  const saveBlob = useCallback(async (blob: Blob, fileName: string) => {
    // Wait for restoration and any folder picker already opened by the user.
    await restorePromiseRef.current;
    const selection = selectionPromiseRef.current;
    if (selection) {
      try {
        await selection;
      } catch {
        // A dismissed picker leaves the restored folder or Downloads as the destination.
      }
    }
    return saveBlobToOutput(blob, fileName, directoryRef.current);
  }, []);

  return {
    folderName: directory?.name ?? null,
    isRestoring,
    supportsFolderPicker: typeof window !== 'undefined' && supportsDirectoryPicker(),
    chooseFolder,
    saveBlob,
  };
}
