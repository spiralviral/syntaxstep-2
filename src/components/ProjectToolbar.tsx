import React, { useRef, useState } from 'react';
import { Check, FilePlus2, FolderOpen, HardDrive, Save } from 'lucide-react';
import { SchemataProject, parseSchemataProject } from '../utils/schemataProject';

interface ProjectToolbarProps {
  folderName: string | null;
  supportsFolderPicker: boolean;
  onChooseFolder: () => Promise<string>;
  onSaveProject: () => Promise<'folder' | 'downloads'>;
  onLoadProject: (project: SchemataProject) => Promise<void>;
}

export const ProjectToolbar: React.FC<ProjectToolbarProps> = ({
  folderName,
  supportsFolderPicker,
  onChooseFolder,
  onSaveProject,
  onLoadProject,
}) => {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');

  const run = async (task: () => Promise<string>) => {
    setBusy(true);
    setError('');
    setStatus('');
    try {
      setStatus(await task());
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'File operation failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleSave = () => run(async () => {
    const destination = await onSaveProject();
    return destination === 'folder' ? 'PROJECT SAVED TO OUTPUT FOLDER' : 'PROJECT SENT TO DOWNLOADS';
  });

  const handleChooseFolder = () => run(async () => {
    const name = await onChooseFolder();
    return `OUTPUT FOLDER · ${name.toUpperCase()}`;
  });

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    await run(async () => {
      const project = parseSchemataProject(await file.text());
      await onLoadProject(project);
      const restoredAudio = project.project.trackAsset ? ' · AUDIO + ANALYSIS RESTORED' : '';
      return `OPENED · ${file.name.toUpperCase()}${restoredAudio}`;
    });
    if (fileRef.current) fileRef.current.value = '';
  };

  const storageLabel = folderName ?? (
    typeof window !== 'undefined' && window.syntaxstepDesktop?.isDesktop
      ? 'LOCAL DESKTOP'
      : 'BROWSER DOWNLOADS'
  );

  return (
    <div className="flex items-center gap-1.5 min-w-0" aria-label="Project files">
      <input
        ref={fileRef}
        type="file"
        accept=".schemata,application/json"
        className="hidden"
        onChange={(event) => void handleFile(event.target.files?.[0])}
      />
      <div className="hidden xl:flex items-center gap-1.5 min-w-0 px-2 py-1 border border-[#ffffff] font-mono text-[9px] uppercase tracking-wider">
        <HardDrive className={folderName ? 'w-3 h-3 text-[#ff0000]' : 'w-3 h-3 text-[#ffffff]'} />
        <span className="max-w-24 truncate">{storageLabel}</span>
        <span className="w-1.5 h-1.5 bg-[#ff0000] animate-pulse" />
      </div>
      {supportsFolderPicker && (
        <button
          type="button"
          onClick={handleChooseFolder}
          disabled={busy}
          title={folderName ? `Change output folder · ${folderName}` : 'Choose an output folder'}
          className="inline-flex items-center gap-1 px-2 py-1.5 border border-[#ffffff] text-[#ffffff] hover:border-[#ff0000] hover:text-[#ff0000] disabled:opacity-40 cursor-pointer font-mono text-[10px] uppercase"
        >
          <FolderOpen className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">{folderName ? 'Folder' : 'Set folder'}</span>
        </button>
      )}
      <button
        type="button"
        onClick={() => void handleSave()}
        disabled={busy}
        title="Save the studio, uploaded audio file, and its analysis/tempo map in one portable .schemata project"
        className="inline-flex items-center gap-1 px-2 py-1.5 border border-[#ff0000] bg-[#ff0000] text-[#ffffff] hover:bg-[#000000] disabled:opacity-40 cursor-pointer font-mono text-[10px] uppercase"
      >
        {busy ? <span className="w-3.5 h-3.5 border border-current border-t-transparent rounded-full animate-spin" /> : <Save className="w-3.5 h-3.5" />}
        <span>Save .schemata</span>
      </button>
      <button
        type="button"
        onClick={() => fileRef.current?.click()}
        disabled={busy}
        title="Open a .schemata project"
        className="inline-flex items-center gap-1 px-2 py-1.5 border border-[#ffffff] text-[#ffffff] hover:border-[#ff0000] hover:text-[#ff0000] disabled:opacity-40 cursor-pointer font-mono text-[10px] uppercase"
      >
        <FilePlus2 className="w-3.5 h-3.5" />
        <span>Open</span>
      </button>
      {(status || error) && (
        <span
          role={error ? 'alert' : 'status'}
          className={`hidden xl:inline max-w-52 truncate font-mono text-[9px] ${error ? 'text-[#ff0000]' : 'text-[#ffffff]'}`}
        >
          {error ? `ERROR · ${error}` : status}
        </span>
      )}
    </div>
  );
};
