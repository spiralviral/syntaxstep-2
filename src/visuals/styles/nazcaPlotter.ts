import type { StyleRenderCtx } from './types';
import { hash2 } from './types';

type Figure = { seed: number; variant: number; drift: number };

/** Phrase-seeded geoglyph grammar, progressively plotted then gently displaced. */
export function drawNazcaPlotter(rc: StyleRenderCtx): void {
  const phrase = Math.floor(rc.beat.bar / 4);
  const state = rc.memory(() => ({ phrase: -1, figure: { seed: 0, variant: 0, drift: 0 } as Figure, wasDrop: false }));
  if (state.phrase !== phrase) {
    state.phrase = phrase;
    state.figure = { seed: rc.seedOffset + phrase * 97, variant: Math.floor(hash2(phrase, 1, rc.seedOffset) * 3), drift: 0 };
  }
  const dropped = rc.beat.isDrop && !state.wasDrop;
  if (dropped) state.figure.drift += (hash2(phrase, 9, state.figure.seed) - 0.5) * 0.08;
  if (rc.isPlaying && !rc.reducedMotion && state.wasDrop) state.figure.drift += rc.dtScale * rc.motion.movement * 0.00012;
  state.wasDrop = rc.beat.isDrop;
  const portrait = rc.composition?.profile.layout === 'portrait';
  const frame = rc.composition?.frame;
  const cx = frame?.focalX ?? rc.mx + rc.w * 0.5;
  const cy = frame?.focalY ?? rc.my + rc.h * 0.5;
  const width = frame?.width ?? rc.w, height = frame?.height ?? rc.h;
  const scale = Math.min(width, height) * (portrait ? 0.31 : 0.38) * rc.vectorScale;
  const seed = state.figure.seed, variant = state.figure.variant;
  const phraseProgress = ((rc.beat.bar % 4) + rc.beat.phase) / 4;
  const reveal = rc.beat.isDrop ? 1 : Math.max(phraseProgress, rc.beat.build);
  const count = Math.max(2, Math.floor(420 * Math.min(1, reveal)));
  const ctx = rc.ctx;
  const rotate = state.figure.drift;
  const point = (x: number, y: number): [number, number] => [
    cx + (x * Math.cos(rotate) - y * Math.sin(rotate)) * scale,
    cy + (x * Math.sin(rotate) + y * Math.cos(rotate)) * scale
  ];
  const strokeGrammar = (kind: number, colour: string, widthPx: number, steps: number): void => {
    const limit = Math.min(steps, count);
    ctx.beginPath();
    for (let i = 0; i <= limit; i++) {
      const u = i / steps;
      let x = 0, y = 0;
      if (kind === 0) {
        const a = u * Math.PI * (9 + variant * 2) + hash2(seed, 2, 1) * 0.3;
        const r = u * (0.56 + hash2(seed, 3, 1) * 0.12);
        x = Math.cos(a) * r; y = Math.sin(a) * r;
      } else if (kind === 1 || kind === 2) {
        const side = kind === 1 ? -1 : 1;
        const a = u * Math.PI * (2.5 + variant) + hash2(seed, kind, 7) * 0.2;
        const r = 0.22 + u * 0.48;
        x = side * r; y = Math.sin(a) * (0.12 + u * 0.2) + (u - 0.5) * 0.18;
      } else {
        const a = u * Math.PI * 2;
        const r = 0.1 + 0.46 * Math.sin(u * Math.PI);
        x = Math.cos(a * (2 + variant)) * r;
        y = Math.sin(a * (2 + variant)) * r * (portrait ? 1.35 : 0.72);
      }
      const [px, py] = point(x, y);
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.strokeStyle = colour;
    ctx.lineWidth = widthPx;
    ctx.stroke();
  };
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  strokeGrammar(0, rc.pal.fgHigh, Math.max(1.2, rc.s * 1.8), 420);
  strokeGrammar(1, rc.pal.fg, Math.max(1, rc.s * 1.25), 420);
  strokeGrammar(2, rc.pal.fg, Math.max(1, rc.s * 1.25), 420);
  strokeGrammar(3, rc.pal.accent, Math.max(0.9, rc.s * 1.1), 420);
  ctx.restore();
}
