import { useState } from 'react';
import { Download } from 'lucide-react';
import type { StudioPatch } from '../types';
import { renderPatchToWav } from '../audio/offlineRender';

function safeFilePart(value: string): string {
  return value.trim().toLowerCase().replace(/[^a-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '') || 'seed';
}

export function WavExportButton({ patch, disabled = false }: { patch: StudioPatch; disabled?: boolean }) {
  const [rendering, setRendering] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState(false);

  const handleRender = async () => {
    if (rendering) return;
    setRendering(true);
    setMessage('RENDERING OFFLINE · 48 KHZ · 16-BIT STEREO');
    setError(false);
    try {
      const result = await renderPatchToWav(patch, { mode: 'loop', bars: 8, sampleRate: 48_000 });
      const url = URL.createObjectURL(result.blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `${safeFilePart(patch.genre ?? 'unknown')}-${safeFilePart(patch.seed)}-8bar.wav`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1500);
      setMessage(
        `EXPORTED · ${result.durationSeconds.toFixed(1)}S · PEAK ${(result.peak * 100).toFixed(1)}% · RMS ${result.rms.toFixed(3)}`
      );
    } catch (cause) {
      setError(true);
      setMessage(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setRendering(false);
    }
  };

  return (
    <div className="mt-4 border border-white/50 p-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-[10px] font-mono text-white/65">OFFLINE PCM EXPORT</div>
          <div className="mt-1 text-[10px] text-white/45">8 bars · 48 kHz · 16-bit stereo WAV</div>
        </div>
        <button
          type="button"
          onClick={handleRender}
          disabled={rendering || disabled}
          className="inline-flex items-center justify-center gap-2 border border-white bg-white px-4 py-2 text-[10px] font-bold text-black hover:border-red-500 hover:bg-red-600 hover:text-white disabled:cursor-wait disabled:opacity-50"
        >
          <Download size={13} /> {rendering ? 'RENDERING…' : 'RENDER 8-BAR WAV'}
        </button>
      </div>
      {message && (
        <p role={error ? 'alert' : 'status'} aria-live="polite" className={`mt-2 text-[10px] font-mono ${error ? 'text-red-400' : 'text-white/65'}`}>
          {message}
        </p>
      )}
    </div>
  );
}
