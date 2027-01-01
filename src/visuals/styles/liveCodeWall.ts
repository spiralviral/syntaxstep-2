import type { StyleRenderCtx } from './types';
import type { ChannelId } from '../../types';

const CHANNELS: ChannelId[] = ['sub', 'click', 'tone', 'noise', 'grain', 'byte', 'perc', 'lead', 'arp', 'sfx'];
const label = (value: string): string => value.toUpperCase().slice(0, 5);

/** Live arrangement/pattern monitor with a portrait-first readable step matrix. */
export function drawLiveSequencerWall(rc: StyleRenderCtx): void {
  const frame = rc.composition?.frame;
  const mx = frame?.x ?? rc.mx, my = frame?.y ?? rc.my;
  const w = frame?.width ?? rc.w, h = frame?.height ?? rc.h;
  const portrait = rc.composition?.profile.layout === 'portrait';
  const ctx = rc.ctx;
  const fs = Math.max(8, Math.min(portrait ? 12 : 15, w / (portrait ? 34 : 48)));
  const top = my + fs * 0.8;
  const left = mx + fs * 0.7;
  const stepCount = rc.patch.stepCount;
  const rows = CHANNELS.length;
  const headerH = fs * 4.1;
  const labelW = fs * 4.8;
  const gridW = w - labelW - fs;
  const cellW = gridW / stepCount;
  const rowH = Math.max(fs * 1.65, Math.min((h - headerH - fs * 2) / rows, fs * 2.5));
  ctx.save();
  ctx.beginPath(); ctx.rect(mx, my, w, h); ctx.clip();
  ctx.fillStyle = rc.pal.bg; ctx.fillRect(mx, my, w, h);
  ctx.textBaseline = 'top'; ctx.textAlign = 'left';
  ctx.font = `600 ${fs}px "IBM Plex Mono", monospace`;
  ctx.fillStyle = rc.pal.accent;
  ctx.fillText(`SYNTAX / ${rc.patch.bpm.toFixed(1)} BPM`, left, top);
  ctx.fillStyle = rc.pal.fg;
  ctx.fillText(`BAR ${String(rc.beat.bar + 1).padStart(3, '0')}  STEP ${String(Math.max(0, rc.currentStep) + 1).padStart(2, '0')}`, left, top + fs * 1.35);
  const imported = /import|upload|external/i.test(rc.patch.sourceLabel);
  const status = imported
    ? `TRACK  SUB ${rc.frame.subEnergy.toFixed(2)} MID ${rc.frame.midEnergy.toFixed(2)} HI ${rc.frame.highEnergy.toFixed(2)}`
    : `BUILD ${Math.round(rc.beat.build * 100)}%  DROP ${rc.beat.isDrop ? 'LIVE' : '—'}  SECTIONS ${rc.patch.arrangement?.length ?? 0}`;
  ctx.fillText(status, left, top + fs * 2.7);
  const gridTop = top + headerH;
  for (let r = 0; r < rows; r++) {
    const channel = CHANNELS[r];
    const pattern = rc.patch.patterns[channel] ?? [];
    const y = gridTop + r * rowH;
    ctx.fillStyle = r % 2 === 0 ? rc.pal.fg : rc.pal.accent;
    ctx.fillText(label(channel), left, y + rowH * 0.18);
    for (let step = 0; step < stepCount; step++) {
      const cell = pattern[step];
      const active = Boolean(cell?.active);
      const x = left + labelW + step * cellW;
      const current = step === ((rc.currentStep % stepCount) + stepCount) % stepCount;
      if (active) {
        ctx.fillStyle = cell.velocity > 0.78 ? rc.pal.accent : rc.pal.fg;
        const height = Math.max(2, rowH * (0.2 + cell.velocity * 0.68));
        ctx.fillRect(x + cellW * 0.12, y + rowH - height, Math.max(1, cellW * 0.76), height);
      }
      if (current) {
        ctx.strokeStyle = rc.pal.accent;
        ctx.lineWidth = Math.max(1, rc.s);
        ctx.strokeRect(x + 0.5, y + 0.5, Math.max(1, cellW - 1), rowH - 1);
      } else if (step % 4 === 0) {
        ctx.fillStyle = rc.pal.fg;
        ctx.fillRect(x, y + rowH - 1, Math.max(1, rc.s), 1);
      }
    }
  }
  const bandY = gridTop + rows * rowH + fs * 0.5;
  const bandW = Math.max(1, w * 0.22);
  const bands = [
    ['SUB', rc.frame.subEnergy], ['MID', rc.frame.midEnergy], ['HI', rc.frame.highEnergy]
  ] as const;
  bands.forEach(([name, value], i) => {
    const x = left + i * bandW;
    ctx.fillStyle = rc.pal.fg;
    ctx.fillText(name, x, bandY);
    ctx.fillStyle = rc.pal.accent;
    ctx.fillRect(x, bandY + fs * 1.25, bandW * Math.max(0, Math.min(1, value)), Math.max(2, fs * 0.3));
  });
  ctx.restore();
}
