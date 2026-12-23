import { useCallback, useEffect, useState } from 'react';

export interface LayoutSizes {
  sideWidth: number;
  stageHeight: number | null;
  compactStageHeight: number | null;
  stageScale: number;
}

const STORAGE_KEY = 'syntaxstep:layout-sizes-v1';

export const DEFAULT_LAYOUT_SIZES: LayoutSizes = {
  sideWidth: 340,
  stageHeight: null,
  compactStageHeight: null,
  stageScale: 100,
};

export const SIDE_WIDTH_MIN = 220;
export const SIDE_WIDTH_MAX = 720;
export const STAGE_HEIGHT_MIN = 140;
export const STAGE_HEIGHT_MAX = 1100;
export const STAGE_SCALE_MIN = 25;
export const STAGE_SCALE_MAX = 100;

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, Math.round(value)));
}

function readStoredSizes(): LayoutSizes {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_LAYOUT_SIZES;
    const parsed = JSON.parse(raw) as Partial<LayoutSizes>;
    return {
      sideWidth:
        typeof parsed.sideWidth === 'number' && Number.isFinite(parsed.sideWidth)
          ? clamp(parsed.sideWidth, SIDE_WIDTH_MIN, SIDE_WIDTH_MAX)
          : DEFAULT_LAYOUT_SIZES.sideWidth,
      stageHeight:
        typeof parsed.stageHeight === 'number' && Number.isFinite(parsed.stageHeight)
          ? clamp(parsed.stageHeight, STAGE_HEIGHT_MIN, STAGE_HEIGHT_MAX)
          : null,
      compactStageHeight:
        typeof parsed.compactStageHeight === 'number' && Number.isFinite(parsed.compactStageHeight)
          ? clamp(parsed.compactStageHeight, STAGE_HEIGHT_MIN, STAGE_HEIGHT_MAX)
          : null,
      stageScale:
        typeof parsed.stageScale === 'number' && Number.isFinite(parsed.stageScale)
          ? clamp(parsed.stageScale, STAGE_SCALE_MIN, STAGE_SCALE_MAX)
          : DEFAULT_LAYOUT_SIZES.stageScale,
    };
  } catch {
    return DEFAULT_LAYOUT_SIZES;
  }
}

export function useLayoutSizes() {
  const [sizes, setSizes] = useState<LayoutSizes>(() =>
    typeof window === 'undefined' ? DEFAULT_LAYOUT_SIZES : readStoredSizes()
  );

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(sizes));
    } catch {
      // Ignore storage quota or privacy-mode errors.
    }
  }, [sizes]);

  const setSideWidth = useCallback((next: number) => {
    const dynamicMax = Math.max(
      SIDE_WIDTH_MIN,
      Math.min(SIDE_WIDTH_MAX, typeof window !== 'undefined' ? window.innerWidth - 280 : SIDE_WIDTH_MAX)
    );
    setSizes((prev) => ({ ...prev, sideWidth: clamp(next, SIDE_WIDTH_MIN, dynamicMax) }));
  }, []);

  const resetSideWidth = useCallback(() => {
    setSizes((prev) => ({ ...prev, sideWidth: DEFAULT_LAYOUT_SIZES.sideWidth }));
  }, []);

  const setStageHeight = useCallback((next: number) => {
    setSizes((prev) => ({ ...prev, stageHeight: clamp(next, STAGE_HEIGHT_MIN, STAGE_HEIGHT_MAX) }));
  }, []);

  const resetStageHeight = useCallback(() => {
    setSizes((prev) => ({ ...prev, stageHeight: null }));
  }, []);

  const setCompactStageHeight = useCallback((next: number) => {
    setSizes((prev) => ({
      ...prev,
      compactStageHeight: clamp(next, STAGE_HEIGHT_MIN, STAGE_HEIGHT_MAX),
    }));
  }, []);

  const resetCompactStageHeight = useCallback(() => {
    setSizes((prev) => ({ ...prev, compactStageHeight: null }));
  }, []);

  const setStageScale = useCallback((next: number) => {
    setSizes((prev) => ({ ...prev, stageScale: clamp(next, STAGE_SCALE_MIN, STAGE_SCALE_MAX) }));
  }, []);

  const resetStageScale = useCallback(() => {
    setSizes((prev) => ({ ...prev, stageScale: DEFAULT_LAYOUT_SIZES.stageScale }));
  }, []);

  return {
    sizes,
    setSideWidth,
    resetSideWidth,
    setStageHeight,
    resetStageHeight,
    setCompactStageHeight,
    resetCompactStageHeight,
    setStageScale,
    resetStageScale,
  };
}
