import type { AspectRatioId } from '../types';

export type CompositionLayout = 'landscape' | 'portrait' | 'classic' | 'square';

export interface CompositionInsets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export interface NormalizedPoint {
  x: number;
  y: number;
}

export interface CompositionProfile {
  id: AspectRatioId;
  label: string;
  layout: CompositionLayout;
  safeInsets: CompositionInsets;
  /** Normalized focal point in the complete output frame. */
  focalPoint: NormalizedPoint;
}

export interface CompositionRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface CompositionFrame extends CompositionRect {
  focalX: number;
  focalY: number;
}

export interface CompositionContext {
  profile: CompositionProfile;
  frame: CompositionFrame;
}

const PROFILES: Record<AspectRatioId, CompositionProfile> = {
  '16:9': {
    id: '16:9',
    label: 'Landscape',
    layout: 'landscape',
    safeInsets: { top: 0.058, right: 0.036, bottom: 0.058, left: 0.036 },
    focalPoint: { x: 0.5, y: 0.49 },
  },
  '9:16': {
    id: '9:16',
    label: 'Portrait',
    layout: 'portrait',
    safeInsets: { top: 0.075, right: 0.055, bottom: 0.135, left: 0.055 },
    focalPoint: { x: 0.5, y: 0.465 },
  },
  '4:3': {
    id: '4:3',
    label: 'Classic',
    layout: 'classic',
    safeInsets: { top: 0.06, right: 0.055, bottom: 0.08, left: 0.055 },
    focalPoint: { x: 0.5, y: 0.49 },
  },
  '1:1': {
    id: '1:1',
    label: 'Square',
    layout: 'square',
    safeInsets: { top: 0.075, right: 0.075, bottom: 0.095, left: 0.075 },
    focalPoint: { x: 0.5, y: 0.49 },
  },
};

/** Return an immutable layout profile selected by the saved export aspect ratio. */
export function getCompositionProfile(aspectRatio: AspectRatioId): CompositionProfile {
  return PROFILES[aspectRatio];
}

/** Resolve the destination-safe drawing frame in output pixels. */
export function getCompositionFrame(
  profile: CompositionProfile,
  width: number,
  height: number
): CompositionFrame {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    return { x: 0, y: 0, width: 0, height: 0, focalX: 0, focalY: 0 };
  }

  const { top, right, bottom, left } = profile.safeInsets;
  const validInsets = [top, right, bottom, left].every(
    (value) => Number.isFinite(value) && value >= 0 && value < 0.45
  );
  if (!validInsets || left + right >= 0.9 || top + bottom >= 0.9) {
    return { x: 0, y: 0, width: 0, height: 0, focalX: 0, focalY: 0 };
  }

  const x = width * left;
  const y = height * top;
  const frameWidth = width * (1 - left - right);
  const frameHeight = height * (1 - top - bottom);
  const focalX = width * profile.focalPoint.x;
  const focalY = height * profile.focalPoint.y;

  return {
    x,
    y,
    width: frameWidth,
    height: frameHeight,
    focalX: Math.max(x, Math.min(x + frameWidth, focalX)),
    focalY: Math.max(y, Math.min(y + frameHeight, focalY)),
  };
}

/** Fit a logical composition inside a rectangle without stretching or cropping it. */
export function fitCompositionRect(
  bounds: CompositionRect,
  aspectRatio: number
): CompositionRect {
  if (
    !Number.isFinite(bounds.x) ||
    !Number.isFinite(bounds.y) ||
    !Number.isFinite(bounds.width) ||
    !Number.isFinite(bounds.height) ||
    !Number.isFinite(aspectRatio) ||
    bounds.width <= 0 ||
    bounds.height <= 0 ||
    aspectRatio <= 0
  ) {
    return { x: 0, y: 0, width: 0, height: 0 };
  }

  const availableAspect = bounds.width / bounds.height;
  if (availableAspect > aspectRatio) {
    const width = bounds.height * aspectRatio;
    return {
      x: bounds.x + (bounds.width - width) / 2,
      y: bounds.y,
      width,
      height: bounds.height,
    };
  }

  const height = bounds.width / aspectRatio;
  return {
    x: bounds.x,
    y: bounds.y + (bounds.height - height) / 2,
    width: bounds.width,
    height,
  };
}
