import { useEffect } from 'react';
import type { StudioPatch, VisualMode } from '../types';
import { generateSeedCode } from '../utils/prng';
import { VISUAL_STYLES } from '../visuals/catalog';

interface UseStudioKeyboardShortcutsArgs {
  togglePlay: () => void;
  onVisualChange: (updates: Partial<StudioPatch['visual']>) => void;
  onApplySeed: (seed: string) => void;
  inverted: boolean;
  visualMode: VisualMode;
}

/** Owns studio-wide keyboard shortcuts and ignores focused interactive controls. */
export function useStudioKeyboardShortcuts({
  togglePlay,
  onVisualChange,
  onApplySeed,
  inverted,
  visualMode,
}: UseStudioKeyboardShortcutsArgs): void {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const tag = target?.tagName;
      const interactive = target?.closest(
        'input, textarea, select, button, a, [role="button"], [role="switch"], [role="slider"], [role="checkbox"], [role="radio"], [contenteditable="true"], [tabindex]:not([tabindex="-1"])'
      );
      if (interactive || target?.isContentEditable || tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (event.code === 'Space') {
        if (tag === 'BUTTON' || tag === 'A' || target?.getAttribute('role') === 'button') return;
        event.preventDefault();
        togglePlay();
      } else if (event.key === 'i' || event.key === 'I') {
        onVisualChange({ inverted: !inverted });
      } else if (event.key === 'r' || event.key === 'R') {
        onApplySeed(generateSeedCode());
      } else if (event.key === '1') onVisualChange({ mode: 'composite' });
      else if (event.key === '2') onVisualChange({ mode: 'barcode' });
      else if (event.key === '3') onVisualChange({ mode: 'vector' });
      else if (event.key === '4') onVisualChange({ mode: 'helix' });
      else if (event.key === '5') onVisualChange({ mode: 'automata' });
      else if (event.key === '6') onVisualChange({ mode: 'spectrogram' });
      else if (event.key === '[' || event.key === ']') {
        const index = VISUAL_STYLES.findIndex((style) => style.id === visualMode);
        const direction = event.key === '[' ? -1 : 1;
        onVisualChange({
          mode: VISUAL_STYLES[(index + direction + VISUAL_STYLES.length) % VISUAL_STYLES.length].id,
        });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [togglePlay, onVisualChange, onApplySeed, inverted, visualMode]);
}
