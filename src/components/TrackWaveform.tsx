import React, { useEffect, useMemo, useRef } from 'react';
import { buildEffectiveBeatGrid } from '../audio/beatTimeline';
import { SyntaxstepTrackPlayer } from '../audio/trackPlayer';
import { TrackAnalysis, TrackReactiveSettings } from '../types';

interface TrackWaveformProps {
  analysis: TrackAnalysis;
  trackPlayer: SyntaxstepTrackPlayer;
  currentTimeSec?: number;
  bpmMultiplier?: TrackReactiveSettings['bpmMultiplier'];
  beatsPerBar?: TrackReactiveSettings['beatsPerBar'];
  tempoMode?: TrackReactiveSettings['tempoMode'];
  flatBpm?: TrackReactiveSettings['flatBpm'];
  onPlayheadTick: (sec: number) => void;
  onSeek: (sec: number) => void;
  compact?: boolean;
}

/**
 * Pure black/white/red interactive peak waveform timeline with
 * authoritative red downbeat grid lines, bold drop flags, pointer scrubbing,
 * and full keyboard slider accessibility.
 */
export const TrackWaveform: React.FC<TrackWaveformProps> = ({
  analysis,
  trackPlayer,
  currentTimeSec = 0,
  bpmMultiplier = 1,
  beatsPerBar,
  tempoMode = 'flat',
  flatBpm,
  onPlayheadTick,
  onSeek,
  compact = false,
}) => {
  const waveCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const scrubbingRef = useRef(false);
  const timeline = useMemo(
    () => buildEffectiveBeatGrid(analysis, bpmMultiplier, beatsPerBar, tempoMode, flatBpm),
    [analysis, bpmMultiplier, beatsPerBar, tempoMode, flatBpm]
  );

  useEffect(() => {
    let rafId = 0;
    let lastUiTick = 0;

    const draw = (now: number) => {
      const canvas = waveCanvasRef.current;
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(200, Math.floor(rect.width));
      const h = Math.max(compact ? 36 : 56, Math.floor(rect.height));
      if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
        canvas.width = Math.floor(w * dpr);
        canvas.height = Math.floor(h * dpr);
      }

      const ctx = canvas.getContext('2d', { alpha: false });
      if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // Pure black ground
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, w, h);

      const dur = Math.max(0.01, analysis.durationSec);
      const curSec = trackPlayer.getCurrentTime();
      const curX = (curSec / dur) * w;

      // Center zero-axis
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, Math.floor(h * 0.5), w, 1);

      // Beat grid ticks (#FFFFFF ticks on top/bottom rail, #FF0000 lines at authoritative downbeats)
      const beatPath = new Path2D();
      const downPath = new Path2D();
      for (let i = 0; i < timeline.beats.length; i++) {
        const bx = Math.round((timeline.beats[i] / dur) * w);
        beatPath.rect(bx, 0, 1, 5);
        beatPath.rect(bx, h - 5, 1, 5);
      }
      for (let i = 0; i < timeline.downbeats.length; i++) {
        const dx = Math.round((timeline.downbeats[i] / dur) * w);
        downPath.rect(dx, 0, 1, h);
      }
      ctx.fillStyle = '#ffffff';
      ctx.fill(beatPath);
      ctx.fillStyle = '#ff0000';
      ctx.fill(downPath);

      // Normalized peak waveform (played = red, upcoming = white)
      const peaks = analysis.waveformPeaks;
      const count = peaks.length;
      const barW = Math.max(1, w / count - 0.8);
      const playedPath = new Path2D();
      const remainPath = new Path2D();
      const midY = h * 0.5;
      const ampMax = h * 0.39;

      for (let i = 0; i < count; i++) {
        const x = (i / count) * w;
        const amp = Math.max(1.5, peaks[i] * ampMax);
        const y = midY - amp;
        const bh = amp * 2;
        if (x <= curX) playedPath.rect(x, y, barW, bh);
        else remainPath.rect(x, y, barW, bh);
      }
      ctx.fillStyle = '#ff0000';
      ctx.fill(playedPath);
      ctx.fillStyle = '#ffffff';
      ctx.fill(remainPath);

      // Drop markers — sharp red flags on top rail
      for (let i = 0; i < analysis.drops.length; i++) {
        const dx = Math.round((analysis.drops[i] / dur) * w);
        ctx.fillStyle = '#ff0000';
        ctx.fillRect(dx - 1, 0, 3, h);
        ctx.fillRect(dx - 4, 0, 9, 8);
      }

      // Live playhead cursor
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(Math.round(curX) - 1, 0, 3, h);
      ctx.fillStyle = '#ff0000';
      ctx.fillRect(Math.round(curX), 0, 1, h);

      if (now - lastUiTick > 100) {
        lastUiTick = now;
        onPlayheadTick(curSec);
      }
      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, [analysis, compact, onPlayheadTick, timeline, trackPlayer]);

  const currentTime = Math.max(0, Math.min(analysis.durationSec, trackPlayer.getCurrentTime()));
  const seekByKeyboard = (key: string) => {
    const duration = Math.max(0, analysis.durationSec);
    const delta = key === 'ArrowRight' ? 1 : key === 'ArrowLeft' ? -1 : key === 'PageUp' ? 10 : key === 'PageDown' ? -10 : 0;
    if (key === 'Home') { onPlayheadTick(0); onSeek(0); return true; }
    if (key === 'End') { onPlayheadTick(duration); onSeek(duration); return true; }
    if (delta !== 0) {
      const next = Math.max(0, Math.min(duration, currentTime + delta));
      onPlayheadTick(next); onSeek(next); return true;
    }
    return false;
  };

  const seekFromPointer = (clientX: number) => {
    const canvas = waveCanvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const sec = ratio * analysis.durationSec;
    onPlayheadTick(sec);
    onSeek(sec);
  };

  const seekToTime = (rawSec: number) => {
    const dur = Math.max(0.01, analysis.durationSec);
    const sec = Math.max(0, Math.min(dur, rawSec));
    onPlayheadTick(sec);
    onSeek(sec);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const dur = Math.max(0.01, analysis.durationSec);
    const cur = trackPlayer.getCurrentTime() || currentTimeSec;
    const step = e.shiftKey ? 10 : 2;
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
      e.preventDefault();
      seekToTime(cur + step);
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
      e.preventDefault();
      seekToTime(cur - step);
    } else if (e.key === 'Home') {
      e.preventDefault();
      seekToTime(0);
    } else if (e.key === 'End') {
      e.preventDefault();
      seekToTime(dur);
    }
  };

  const durRounded = Math.max(0.01, analysis.durationSec);
  const clampedCur = Math.max(0, Math.min(durRounded, currentTimeSec));
  const formatVal = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${m}:${String(s).padStart(2, '0')}`;
  };

  return (
    <div
      role="slider"
      tabIndex={0}
      aria-label="Track playback position"
      aria-valuemin={0}
      aria-valuemax={Number(durRounded.toFixed(1))}
      aria-valuenow={Number(clampedCur.toFixed(1))}
      aria-valuetext={`${formatVal(clampedCur)} of ${formatVal(durRounded)}`}
      onKeyDown={handleKeyDown}
      className="border border-white/45 bg-[#000000] relative focus-visible:outline-2 focus-visible:outline-[#ff0000] focus-visible:outline-offset-1"
    >
      <canvas
        ref={waveCanvasRef}
        role="slider"
        tabIndex={0}
        aria-label="Track position"
        title="Click or drag to move through the song. White ticks show beats, red lines mark bars, and the playhead shows the current position."
        aria-valuemin={0}
        aria-valuemax={Math.max(0, analysis.durationSec)}
        aria-valuenow={currentTime}
        aria-valuetext={`${Math.floor(currentTime / 60)}:${String(Math.floor(currentTime % 60)).padStart(2, '0')} of ${Math.floor(analysis.durationSec / 60)}:${String(Math.floor(analysis.durationSec % 60)).padStart(2, '0')}`}
        onKeyDown={(e) => { if (seekByKeyboard(e.key)) e.preventDefault(); }}
        onPointerDown={(e) => {
          scrubbingRef.current = true;
          e.currentTarget.setPointerCapture(e.pointerId);
          seekFromPointer(e.clientX);
        }}
        onPointerMove={(e) => {
          if (scrubbingRef.current) seekFromPointer(e.clientX);
        }}
        onPointerUp={(e) => {
          scrubbingRef.current = false;
          try {
            e.currentTarget.releasePointerCapture(e.pointerId);
          } catch {
            // noop
          }
        }}
        className={`block w-full cursor-ew-resize select-none ${compact ? 'h-12' : 'h-20'}`}
      />
    </div>
  );
};
