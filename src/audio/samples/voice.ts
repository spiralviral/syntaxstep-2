import type { SampleAsset } from './bank';

export interface SamplePlayOptions {
  time: number;
  velocity: number;
  pitchSemitones?: number;
  startOffsetSec?: number;
  endOffsetSec?: number;
  attackSec?: number;
  releaseSec?: number;
  reverse?: boolean;
}

/** Tracks active choke-group voices so closed hats cleanly silence open hats. */
export class SampleChokeTracker {
  private readonly active = new Map<string, Array<{ stop: (when: number) => void }>>();

  public register(group: string | undefined, handle: { stop: (when: number) => void }, time: number): void {
    if (!group) return;
    const prev = this.active.get(group) ?? [];
    for (const old of prev) {
      try {
        old.stop(time + 0.005);
      } catch {
        // Already ended
      }
    }
    this.active.set(group, [handle]);
  }

  public clear(): void {
    this.active.clear();
  }
}

/** Plays a decoded AudioBuffer sample one-shot with pitch shift, trim, envelope, optional reverse, and choke handling. */
export function triggerSampleVoice(
  ctx: BaseAudioContext,
  dest: AudioNode,
  buffer: AudioBuffer,
  asset: SampleAsset,
  opts: SamplePlayOptions,
  chokeTracker?: SampleChokeTracker
): AudioBufferSourceNode {
  let playBuf = buffer;
  if (opts.reverse) {
    playBuf = ctx.createBuffer(buffer.numberOfChannels, buffer.length, buffer.sampleRate);
    for (let c = 0; c < buffer.numberOfChannels; c++) {
      const src = buffer.getChannelData(c);
      const dst = playBuf.getChannelData(c);
      for (let i = 0; i < src.length; i++) dst[i] = src[src.length - 1 - i];
    }
  }

  const source = ctx.createBufferSource();
  source.buffer = playBuf;
  const totalSemis = asset.tuneSemitones + (opts.pitchSemitones ?? 0);
  source.playbackRate.value = Math.pow(2, totalSemis / 12);

  const gain = ctx.createGain();
  const assetGain = Math.pow(10, asset.gainDb / 20);
  const peak = Math.max(0.0001, Math.min(1, opts.velocity) * assetGain);
  const attack = Math.max(0.001, opts.attackSec ?? 0.002);
  const release = Math.max(0.008, opts.releaseSec ?? 0.03);
  const startOffset = Math.max(0, opts.startOffsetSec ?? 0);
  const endOffset = opts.endOffsetSec ? Math.min(playBuf.duration, opts.endOffsetSec) : playBuf.duration;
  const playDur = Math.max(0.01, (endOffset - startOffset) / source.playbackRate.value);

  gain.gain.setValueAtTime(0.0001, opts.time);
  gain.gain.linearRampToValueAtTime(peak, opts.time + attack);
  gain.gain.setValueAtTime(peak, opts.time + Math.max(attack, playDur - release));
  gain.gain.exponentialRampToValueAtTime(0.0001, opts.time + playDur);

  source.connect(gain);
  gain.connect(dest);
  source.start(opts.time, startOffset, endOffset - startOffset);

  chokeTracker?.register(asset.chokeGroup, source, opts.time);
  return source;
}
