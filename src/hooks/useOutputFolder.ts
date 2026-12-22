import { useCallback, useEffect, useState } from 'react';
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

  useEffect(() => {
    let active = true;
    void restoreOutputDirectory().then((handle) => {
      if (active) setDirectory(handle);
    }).finally(() => {
      if (active) setIsRestoring(false);
    });
    return () => { active = false; };
  }, []);

  const chooseFolder = useCallback(async () => {
    const handle = await chooseOutputDirectory();
    setDirectory(handle);
    return handle.name;
  }, []);

  const saveBlob = useCallback(
    (blob: Blob, fileName: string) => saveBlobToOutput(blob, fileName, directory),
    [directory]
  );

  return {
    folderName: directory?.name ?? null,
    isRestoring,
    supportsFolderPicker: typeof window !== 'undefined' && supportsDirectoryPicker(),
    chooseFolder,
    saveBlob,
  };
}
