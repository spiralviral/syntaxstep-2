import { useCallback, useState } from 'react';

export interface AudioMeterLevels {
  rms: number;
  peak: number;
}

const SILENT_LEVELS: AudioMeterLevels = { rms: 0, peak: 0 };

export function useAudioMeter() {
  const [levels, setLevels] = useState<AudioMeterLevels>(SILENT_LEVELS);
  const publish = useCallback((next: AudioMeterLevels) => {
    setLevels((previous) => {
      const peak = Math.max(0, Math.min(1, next.peak));
      return {
        rms: Math.max(0, Math.min(1, next.rms)),
        peak: Math.max(peak, previous.peak * 0.94),
      };
    });
  }, []);
  return { levels, publish };
}
