import React, { useEffect, useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, Copy, Scissors, Trash2, Undo2, Redo2, Sparkles, Type } from 'lucide-react';
import type { StudioPatch, TrackAnalysis, VisualMode } from '../types';
import { VISUAL_STYLES } from '../visuals/catalog';
import {
  createChoreographyFromAnalysis,
  deleteEditorClip,
  duplicateEditorClip,
  insertEditorClip,
  moveEditorClip,
  reorderEditorTrack,
  resizeEditorClip,
  snapEditorTime,
  splitEditorClip,
  updateEditorClip,
} from '../editor/timeline';
import type { AutomationEditorClip, AutomationTarget, EditorClip, EditorTimeline, EditorTrack } from '../editor/types';

interface VideoEditorProps {
  timeline: EditorTimeline;
  patch: StudioPatch;
  analysis: TrackAnalysis | null;
  currentTimeSec: number;
  getCurrentTime: () => number;
  isPlaying: boolean;
  hasAudio: boolean;
  onTimelineChange: (timeline: EditorTimeline) => void;
  onSeek: (timeSec: number) => void;
  onPlay: () => void;
  onPause: () => void;
  onSetExportDuration: (durationSec: number) => void;
}

const TARGET_LABELS: Record<AutomationTarget, string> = {
  complexity: 'Complexity',
  glow: 'Glow',
  persistence: 'Persistence',
  barcodeDensity: 'Barcode density',
  vectorScale: 'Visual scale',
};

const formatTime = (seconds: number) => {
  const safe = Math.max(0, seconds);
  const minutes = Math.floor(safe / 60);
  return `${minutes}:${(safe % 60).toFixed(1).padStart(4, '0')}`;
};

function clipClass(track: EditorTrack): string {
  if (track.kind === 'audio') return 'border-white bg-white/15 text-white';
  if (track.kind === 'visual') return 'border-[#ff0000] bg-[#ff0000]/15 text-white';
  if (track.kind === 'overlay') return 'border-[#d6aa63] bg-[#d6aa63]/15 text-white';
  if (track.kind === 'choreography') return 'border-[#54a78d] bg-[#54a78d]/15 text-white';
  return 'border-[#8e83dd] bg-[#8e83dd]/15 text-white';
}

function clipName(clip: EditorClip): string {
  if (clip.type === 'visual') return `${clip.visualMode} · ${clip.seed}`;
  if (clip.type === 'overlay') return clip.text || 'Empty title';
  if (clip.type === 'choreography') return `${clip.phraseKind} · ${Math.round(clip.intensity * 100)}%`;
  if (clip.type === 'automation') return `${TARGET_LABELS[clip.target]} · ${clip.generated ? 'AUTO' : 'USER'}`;
  return clip.name;
}

export const VideoEditor: React.FC<VideoEditorProps> = ({
  timeline, patch, analysis, currentTimeSec, getCurrentTime, isPlaying, hasAudio,
  onTimelineChange, onSeek, onPlay, onPause, onSetExportDuration,
}) => {
  const [selected, setSelected] = useState<{ trackId: string; clipId: string } | null>(null);
  const [undoStack, setUndoStack] = useState<EditorTimeline[]>([]);
  const [redoStack, setRedoStack] = useState<EditorTimeline[]>([]);
  const [playhead, setPlayhead] = useState(currentTimeSec);
  const [showAutomationHelp, setShowAutomationHelp] = useState(false);

  useEffect(() => {
    setPlayhead(currentTimeSec);
  }, [currentTimeSec]);

  useEffect(() => {
    if (!isPlaying) return;
    let raf = 0;
    let last = 0;
    const tick = (now: number) => {
      if (now - last > 45) {
        last = now;
        setPlayhead(getCurrentTime());
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [isPlaying, getCurrentTime]);

  const selectedTrack = timeline.tracks.find((track) => track.id === selected?.trackId) ?? null;
  const selectedClip = selectedTrack?.clips.find((clip) => clip.id === selected?.clipId) ?? null;
  const timelineWidth = Math.max(900, Math.ceil(timeline.durationSec * 42));
  const selectedRange = useMemo(() => selectedClip
    ? { start: selectedClip.startSec, end: selectedClip.startSec + selectedClip.durationSec }
    : null, [selectedClip]);

  const commit = (next: EditorTimeline) => {
    if (next === timeline) return;
    setUndoStack((previous) => [...previous.slice(-79), timeline]);
    setRedoStack([]);
    onTimelineChange(next);
  };

  const seek = (timeSec: number) => {
    const next = Math.max(0, Math.min(timeline.durationSec, timeSec));
    setPlayhead(next);
    onSeek(next);
  };

  const addVisual = (trackId = 'visual-main') => {
    const track = timeline.tracks.find((item) => item.id === trackId && item.kind === 'visual');
    if (!track) return;
    const startSec = Math.min(timeline.durationSec - 0.1, snapEditorTime(playhead, timeline.snapMode, analysis, timeline));
    const durationSec = Math.max(0.1, Math.min(5, timeline.durationSec - startSec));
    const id = `visual-${Date.now()}`;
    const clip: EditorClip = {
      id, name: 'Visual scene', type: 'visual', startSec, durationSec, enabled: true,
      visualMode: patch.visual.mode, seed: patch.seed, opacity: 1, inverted: patch.visual.inverted,
    };
    commit(insertEditorClip(timeline, track.id, clip));
    setSelected({ trackId: track.id, clipId: id });
  };

  const addOverlay = () => {
    const track = timeline.tracks.find((item) => item.kind === 'overlay');
    if (!track) return;
    const startSec = Math.min(timeline.durationSec - 0.1, snapEditorTime(playhead, timeline.snapMode, analysis, timeline));
    const id = `title-${Date.now()}`;
    const clip: EditorClip = {
      id, name: 'Title overlay', type: 'overlay', startSec,
      durationSec: Math.max(0.1, Math.min(4, timeline.durationSec - startSec)),
      enabled: true, text: 'YOUR TITLE', x: 0.5, y: 0.82, fontSize: 54, opacity: 1, color: 'white',
    };
    commit(insertEditorClip(timeline, track.id, clip));
    setSelected({ trackId: track.id, clipId: id });
  };

  const addAutomation = () => {
    const track = timeline.tracks.find((item) => item.kind === 'automation');
    if (!track) return;
    const startSec = Math.min(timeline.durationSec - 0.1, snapEditorTime(playhead, timeline.snapMode, analysis, timeline));
    const durationSec = Math.max(0.1, Math.min(8, timeline.durationSec - startSec));
    const id = `automation-${Date.now()}`;
    const clip: AutomationEditorClip = {
      id, name: 'Complexity automation', type: 'automation', startSec, durationSec,
      enabled: true, target: 'complexity', generated: false,
      points: [
        { timeOffsetSec: 0, value: patch.visual.complexity, curve: 'ease' },
        { timeOffsetSec: durationSec, value: Math.min(1, patch.visual.complexity + 0.25), curve: 'linear' },
      ],
    };
    commit(insertEditorClip(timeline, track.id, clip));
    setSelected({ trackId: track.id, clipId: id });
  };

  const updateSelected = (update: (clip: EditorClip) => EditorClip) => {
    if (!selected) return;
    commit(updateEditorClip(timeline, selected.trackId, selected.clipId, update));
  };

  const splitSelected = () => {
    if (!selectedClip || !selectedTrack) return;
    const id = `${selectedClip.id}-split-${Math.round(playhead * 1000)}`;
    const next = splitEditorClip(timeline, selectedTrack.id, selectedClip.id, playhead, id);
    if (next !== timeline) {
      commit(next);
      setSelected({ trackId: selectedTrack.id, clipId: id });
    }
  };

  const duplicateSelected = () => {
    if (!selectedClip || !selectedTrack) return;
    const id = `${selectedClip.id}-copy-${Date.now()}`;
    const next = duplicateEditorClip(timeline, selectedTrack.id, selectedClip.id, id);
    if (next !== timeline) {
      commit(next);
      setSelected({ trackId: selectedTrack.id, clipId: id });
    }
  };

  const deleteSelected = () => {
    if (!selected || !selectedClip || selectedClip.locked) return;
    commit(deleteEditorClip(timeline, selected.trackId, selected.clipId));
    setSelected(null);
  };

  const moveClipFromDrop = (event: React.DragEvent<HTMLDivElement>, track: EditorTrack) => {
    event.preventDefault();
    const token = event.dataTransfer.getData('application/x-syntaxstep-clip');
    const [sourceTrackId, clipId] = token.split('|');
    const sourceTrack = timeline.tracks.find((item) => item.id === sourceTrackId);
    const sourceClip = sourceTrack?.clips.find((item) => item.id === clipId);
    if (!sourceTrack || !sourceClip || sourceTrack.locked || track.locked || sourceClip.locked || sourceTrack.kind !== track.kind) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (event.clientX - rect.left) / Math.max(1, rect.width)));
    const raw = ratio * timeline.durationSec;
    const snapped = snapEditorTime(raw, timeline.snapMode, analysis, timeline);
    if (sourceTrackId === track.id) {
      commit(moveEditorClip(timeline, track.id, clipId, snapped));
    } else {
      const withoutSource = deleteEditorClip(timeline, sourceTrackId, clipId);
      const startSec = Math.max(0, Math.min(snapped, timeline.durationSec - sourceClip.durationSec));
      commit(insertEditorClip(withoutSource, track.id, { ...sourceClip, startSec } as EditorClip));
    }
  };

  const updateTrack = (trackId: string, update: (track: EditorTrack) => EditorTrack) => {
    commit({ ...timeline, tracks: timeline.tracks.map((track) => track.id === trackId ? update(track) : track) });
  };

  const undo = () => {
    const previous = undoStack[undoStack.length - 1];
    if (!previous) return;
    setUndoStack((stack) => stack.slice(0, -1));
    setRedoStack((stack) => [...stack, timeline]);
    onTimelineChange(previous);
  };

  const redo = () => {
    const next = redoStack[redoStack.length - 1];
    if (!next) return;
    setRedoStack((stack) => stack.slice(0, -1));
    setUndoStack((stack) => [...stack, timeline]);
    onTimelineChange(next);
  };

  const generateChoreography = () => {
    if (!analysis) return;
    commit(createChoreographyFromAnalysis(timeline, analysis));
    setSelected(null);
  };

  return (
    <section aria-label="Video editor" className="min-w-0 border border-white bg-black">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-white px-3 py-3">
        <div>
          <p className="font-mono text-[9px] tracking-[0.2em] text-[#ff0000]">VIDEO STUDIO / EDITOR</p>
          <h1 className="text-xl font-bold tracking-tight">Timeline & Choreography</h1>
          <p className="mt-1 text-[10px] text-white/60">{timeline.durationSec.toFixed(1)} SEC · {timeline.fps} FPS · {timeline.tracks.reduce((sum, track) => sum + track.clips.length, 0)} CLIPS</p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <button type="button" aria-label="Undo timeline edit" onClick={undo} disabled={!undoStack.length} className="border border-white p-2 disabled:opacity-30"><Undo2 size={14} /></button>
          <button type="button" aria-label="Redo timeline edit" onClick={redo} disabled={!redoStack.length} className="border border-white p-2 disabled:opacity-30"><Redo2 size={14} /></button>
          <button type="button" onClick={() => addVisual('visual-main')} className="border border-[#ff0000] px-2.5 py-2 font-mono text-[9px] text-[#ff0000] hover:bg-[#ff0000] hover:text-white">+ VISUAL CLIP</button>
          <button type="button" aria-label="Add visual clip to Visual 02" onClick={() => addVisual('visual-overlay')} className="border border-white px-2.5 py-2 font-mono text-[9px] hover:border-[#ff0000]">+ LAYER 02</button>
          <button type="button" onClick={addOverlay} className="border border-white px-2.5 py-2 font-mono text-[9px] hover:border-[#d6aa63]"><Type size={12} className="mr-1 inline" />TITLE</button>
          <button type="button" onClick={addAutomation} className="border border-white px-2.5 py-2 font-mono text-[9px]">+ AUTOMATION</button>
          <button type="button" onClick={generateChoreography} disabled={!analysis} className="border border-[#54a78d] px-2.5 py-2 font-mono text-[9px] text-[#54a78d] disabled:opacity-30"><Sparkles size={12} className="mr-1 inline" />AUTO CHOREOGRAPHY</button>
        </div>
      </header>

      <div className="flex flex-wrap items-center gap-2 border-b border-white px-3 py-2">
        <button type="button" onClick={isPlaying ? onPause : onPlay} disabled={!hasAudio} className="border border-white px-3 py-1.5 font-mono text-[10px] disabled:opacity-30">{isPlaying ? 'PAUSE' : 'PLAY'}</button>
        <span className="font-mono text-[10px] text-[#ff0000] tabular-nums">{formatTime(playhead)}</span>
        <label className="ml-auto flex items-center gap-2 font-mono text-[9px] text-white/70">SNAP
          <select aria-label="Timeline snap mode" value={timeline.snapMode} onChange={(event) => commit({ ...timeline, snapMode: event.target.value as EditorTimeline['snapMode'] })} className="bg-black border border-white px-2 py-1 text-white">
            <option value="off">Off</option><option value="beat">Beat</option><option value="bar">Bar</option><option value="phrase">Phrase</option>
          </select>
        </label>
        <button type="button" onClick={() => onSetExportDuration(Math.ceil(timeline.durationSec))} className="border border-white px-2.5 py-1.5 font-mono text-[9px] hover:border-[#ff0000]">USE TIMELINE LENGTH FOR EXPORT</button>
      </div>

      <div className="overflow-x-auto">
        <div style={{ width: `max(100%, ${timelineWidth}px)` }}>
          <div className="relative h-9 border-b border-white/50 bg-white/[0.03]" onClick={(event) => {
            const rect = event.currentTarget.getBoundingClientRect();
            seek(((event.clientX - rect.left) / rect.width) * timeline.durationSec);
          }} role="slider" aria-label="Timeline playhead" aria-valuemin={0} aria-valuemax={timeline.durationSec} aria-valuenow={Math.round(playhead * 10) / 10} tabIndex={0}
          onKeyDown={(event) => {
            if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
              event.preventDefault();
              seek(playhead + (event.key === 'ArrowRight' ? 0.5 : -0.5));
            }
          }}>
            {Array.from({ length: Math.ceil(timeline.durationSec / 5) + 1 }, (_, index) => index * 5).filter((time) => time <= timeline.durationSec).map((time) => (
              <div key={time} className="absolute inset-y-0 border-l border-white/20" style={{ left: `${(time / timeline.durationSec) * 100}%` }}>
                <span className="ml-1 mt-1 block font-mono text-[8px] text-white/60">{formatTime(time)}</span>
              </div>
            ))}
            <div className="pointer-events-none absolute inset-y-0 w-px bg-[#ff0000] z-20" style={{ left: `${(playhead / timeline.durationSec) * 100}%` }} />
          </div>

          {timeline.tracks.map((track, index) => (
            <div key={track.id} className="grid grid-cols-[142px_minmax(0,1fr)] border-b border-white/30">
              <div className="flex min-w-0 items-center justify-between gap-1 border-r border-white/40 px-2 py-2">
                <div className="min-w-0">
                  <div className="truncate font-mono text-[9px] font-bold">{track.name}</div>
                  <div className="font-mono text-[8px] text-white/45">{track.kind.toUpperCase()} · {track.clips.length}</div>
                </div>
                <div className="flex shrink-0 flex-col">
                  <button type="button" aria-label={`Move ${track.name} up`} onClick={() => commit(reorderEditorTrack(timeline, track.id, -1))} disabled={index === 0} className="text-white/50 hover:text-white disabled:opacity-15"><ChevronUp size={12} /></button>
                  <button type="button" aria-label={`Move ${track.name} down`} onClick={() => commit(reorderEditorTrack(timeline, track.id, 1))} disabled={index === timeline.tracks.length - 1} className="text-white/50 hover:text-white disabled:opacity-15"><ChevronDown size={12} /></button>
                </div>
              </div>
              <div className="relative min-h-[58px] bg-white/[0.025]" onDragOver={(event) => event.preventDefault()} onDrop={(event) => moveClipFromDrop(event, track)}
                onClick={(event) => {
                  if ((event.target as HTMLElement).closest('[data-editor-clip]')) return;
                  const rect = event.currentTarget.getBoundingClientRect();
                  seek(((event.clientX - rect.left) / rect.width) * timeline.durationSec);
                }}>
                {Array.from({ length: Math.ceil(timeline.durationSec / 5) + 1 }, (_, mark) => mark * 5).filter((time) => time <= timeline.durationSec).map((time) => (
                  <div key={time} className="pointer-events-none absolute inset-y-0 border-l border-white/10" style={{ left: `${(time / timeline.durationSec) * 100}%` }} />
                ))}
                {track.clips.map((clip) => {
                  const left = (clip.startSec / timeline.durationSec) * 100;
                  const width = (clip.durationSec / timeline.durationSec) * 100;
                  const active = selected?.clipId === clip.id && selected.trackId === track.id;
                  return (
                    <button key={clip.id} type="button" draggable={!clip.locked && !track.locked}
                      data-editor-clip
                      onDragStart={(event) => event.dataTransfer.setData('application/x-syntaxstep-clip', `${track.id}|${clip.id}`)}
                      onClick={(event) => { event.stopPropagation(); setSelected({ trackId: track.id, clipId: clip.id }); seek(Math.max(clip.startSec, Math.min(playhead, clip.startSec + clip.durationSec))); }}
                      aria-pressed={active}
                      title={`${clip.name} · ${formatTime(clip.startSec)}–${formatTime(clip.startSec + clip.durationSec)}`}
                      className={`absolute top-2 bottom-2 min-w-[28px] overflow-hidden border px-2 text-left text-[9px] ${clipClass(track)} ${active ? 'ring-1 ring-white' : ''} ${clip.enabled ? '' : 'opacity-30'}`}
                      style={{ left: `${left}%`, width: `${Math.max(width, 1.2)}%` }}
                    >
                      <span className="block truncate font-semibold">{clipName(clip)}</span>
                      <span className="block truncate font-mono text-[8px] opacity-65">{formatTime(clip.startSec)} / {clip.durationSec.toFixed(1)}s</span>
                    </button>
                  );
                })}
                <div className="pointer-events-none absolute inset-y-0 z-10 w-px bg-[#ff0000]" style={{ left: `${(playhead / timeline.durationSec) * 100}%` }} />
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_340px] border-t border-white">
        <div className="min-w-0 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-mono text-[10px] font-bold tracking-wider text-[#ff0000]">CLIP OPERATIONS</h2>
            <div className="flex flex-wrap gap-1.5">
              <button type="button" onClick={splitSelected} disabled={!selectedClip || selectedClip.locked || playhead <= selectedClip.startSec || playhead >= selectedClip.startSec + selectedClip.durationSec} className="border border-white px-2 py-1.5 text-[9px] disabled:opacity-25"><Scissors size={12} className="mr-1 inline" />SPLIT</button>
              <button type="button" onClick={duplicateSelected} disabled={!selectedClip || selectedClip.locked} className="border border-white px-2 py-1.5 text-[9px] disabled:opacity-25"><Copy size={12} className="mr-1 inline" />DUPLICATE</button>
              <button type="button" onClick={deleteSelected} disabled={!selectedClip || selectedClip.locked} className="border border-[#ff0000] px-2 py-1.5 text-[9px] text-[#ff0000] disabled:opacity-25"><Trash2 size={12} className="mr-1 inline" />DELETE</button>
            </div>
          </div>
          <div className="mt-2 flex flex-wrap gap-1.5">
            <button type="button" onClick={() => selectedClip && selectedTrack && commit(resizeEditorClip(timeline, selectedTrack.id, selectedClip.id, 'start', -0.25))} disabled={!selectedClip || selectedClip.locked} className="border border-white/50 px-2 py-1 text-[8px] disabled:opacity-25">EXTEND START −0.25s</button>
            <button type="button" onClick={() => selectedClip && selectedTrack && commit(resizeEditorClip(timeline, selectedTrack.id, selectedClip.id, 'start', 0.25))} disabled={!selectedClip || selectedClip.locked} className="border border-white/50 px-2 py-1 text-[8px] disabled:opacity-25">TRIM START +0.25s</button>
            <button type="button" onClick={() => selectedClip && selectedTrack && commit(resizeEditorClip(timeline, selectedTrack.id, selectedClip.id, 'end', -0.25))} disabled={!selectedClip || selectedClip.locked} className="border border-white/50 px-2 py-1 text-[8px] disabled:opacity-25">TRIM END −0.25s</button>
            <button type="button" onClick={() => selectedClip && selectedTrack && commit(resizeEditorClip(timeline, selectedTrack.id, selectedClip.id, 'end', 0.25))} disabled={!selectedClip || selectedClip.locked} className="border border-white/50 px-2 py-1 text-[8px] disabled:opacity-25">EXTEND END +0.25s</button>
          </div>
          <p className="mt-2 text-[9px] leading-relaxed text-white/50">Drag a clip horizontally to reposition it. Click the ruler or a lane to seek. Beat/bar/phrase snapping applies to new positions. Audio source is locked as the master soundtrack; visual and overlay clips are independently editable.</p>
          {selectedRange && <p className="mt-1 font-mono text-[9px] text-white/50">SELECTED RANGE · {formatTime(selectedRange.start)} → {formatTime(selectedRange.end)}</p>}
        </div>

        <aside className="border-t border-white/50 p-3 xl:border-l xl:border-t-0">
          <h2 className="font-mono text-[10px] font-bold tracking-wider text-[#ff0000]">INSPECTOR</h2>
          {!selectedClip && <p className="mt-3 text-[10px] text-white/50">Select a timeline clip to edit its properties.</p>}

          {selectedClip?.type === 'visual' && (
            <div className="mt-3 space-y-2">
              <label className="block text-[9px] text-white/60">VISUAL STYLE
                <select aria-label="Clip visual style" value={selectedClip.visualMode} onChange={(event) => updateSelected((clip) => clip.type === 'visual' ? { ...clip, visualMode: event.target.value as VisualMode } : clip)} className="mt-1 w-full border border-white bg-black px-2 py-2 text-[10px]">
                  {VISUAL_STYLES.map((style) => <option key={style.id} value={style.id}>{style.index} · {style.label}</option>)}
                </select>
              </label>
              <label className="block text-[9px] text-white/60">SEED
                <input aria-label="Clip seed" value={selectedClip.seed} onChange={(event) => updateSelected((clip) => clip.type === 'visual' ? { ...clip, seed: event.target.value } : clip)} className="mt-1 w-full border border-white bg-black px-2 py-2 font-mono text-[10px]" />
              </label>
              <label className="block text-[9px] text-white/60">LAYER OPACITY · {Math.round(selectedClip.opacity * 100)}%
                <input aria-label="Clip opacity" type="range" min="0" max="1" step="0.01" value={selectedClip.opacity} onChange={(event) => updateSelected((clip) => clip.type === 'visual' ? { ...clip, opacity: Number(event.target.value) } : clip)} className="mt-1 w-full accent-[#ff0000]" />
              </label>
              <label className="flex items-center gap-2 text-[9px]"><input type="checkbox" checked={selectedClip.inverted} onChange={(event) => updateSelected((clip) => clip.type === 'visual' ? { ...clip, inverted: event.target.checked } : clip)} />Inverted layer</label>
              <div className="space-y-1 border-t border-white/40 pt-2">
                <label className="block text-[9px] text-white/60">TRANSITION IN · {selectedClip.transitionIn?.generated ? 'AUTO' : 'MANUAL'}
                  <select aria-label="Incoming transition" value={selectedClip.transitionIn?.kind ?? 'none'}
                    onChange={(event) => updateSelected((clip) => {
                      if (clip.type !== 'visual') return clip;
                      if (event.target.value === 'none') {
                        const { transitionIn: _transitionIn, ...withoutTransition } = clip;
                        return withoutTransition;
                      }
                      return { ...clip, transitionIn: {
                        kind: event.target.value as 'wipe' | 'slices' | 'grid-flip',
                        durationSec: clip.transitionIn?.durationSec ?? 1,
                      } };
                    })}
                    className="mt-1 w-full border border-white bg-black px-2 py-2 text-[10px]">
                    <option value="none">Off</option><option value="wipe">Wipe</option>
                    <option value="slices">Slices</option><option value="grid-flip">Grid flip</option>
                  </select>
                </label>
                <label className="block text-[9px] text-white/60">DURATION · {(selectedClip.transitionIn?.durationSec ?? 1).toFixed(2)}s
                  <input aria-label="Transition duration" type="range" min="0.1" max="4" step="0.05"
                    disabled={!selectedClip.transitionIn} value={selectedClip.transitionIn?.durationSec ?? 1}
                    onChange={(event) => updateSelected((clip) => clip.type === 'visual' && clip.transitionIn
                      ? { ...clip, transitionIn: { ...clip.transitionIn, durationSec: Number(event.target.value) } } : clip)}
                    className="mt-1 w-full accent-[#ff0000] disabled:opacity-30" />
                </label>
                {selectedClip.transitionIn?.generated && selectedClip.transitionIn.finishOnDrop && (
                  <p className="text-[8px] leading-relaxed text-[#ff0000]">AUTO GRID FLIP · 034 TRUCHET MAZE → 136 PCB TRACES · FINISHES ON DROP</p>
                )}
              </div>
            </div>
          )}

          {selectedClip?.type === 'overlay' && (
            <div className="mt-3 space-y-2">
              <label className="block text-[9px] text-white/60">TEXT
                <textarea aria-label="Overlay text" rows={2} value={selectedClip.text} onChange={(event) => updateSelected((clip) => clip.type === 'overlay' ? { ...clip, text: event.target.value.slice(0, 240) } : clip)} className="mt-1 w-full border border-white bg-black px-2 py-2 text-[10px]" />
              </label>
              <label className="block text-[9px] text-white/60">HORIZONTAL · {Math.round(selectedClip.x * 100)}%
                <input aria-label="Overlay horizontal position" type="range" min="0" max="1" step="0.01" value={selectedClip.x} onChange={(event) => updateSelected((clip) => clip.type === 'overlay' ? { ...clip, x: Number(event.target.value) } : clip)} className="w-full accent-[#ff0000]" />
              </label>
              <label className="block text-[9px] text-white/60">VERTICAL · {Math.round(selectedClip.y * 100)}%
                <input aria-label="Overlay vertical position" type="range" min="0" max="1" step="0.01" value={selectedClip.y} onChange={(event) => updateSelected((clip) => clip.type === 'overlay' ? { ...clip, y: Number(event.target.value) } : clip)} className="w-full accent-[#ff0000]" />
              </label>
              <label className="block text-[9px] text-white/60">SIZE · {selectedClip.fontSize}px
                <input aria-label="Overlay font size" type="range" min="8" max="180" step="1" value={selectedClip.fontSize} onChange={(event) => updateSelected((clip) => clip.type === 'overlay' ? { ...clip, fontSize: Number(event.target.value) } : clip)} className="w-full accent-[#ff0000]" />
              </label>
              <div className="flex gap-2">
                <label className="flex items-center gap-1 text-[9px]">COLOR
                  <select aria-label="Overlay color" value={selectedClip.color} onChange={(event) => updateSelected((clip) => clip.type === 'overlay' ? { ...clip, color: event.target.value as 'white' | 'red' } : clip)} className="border border-white bg-black px-2 py-1">
                    <option value="white">White</option><option value="red">Red</option>
                  </select>
                </label>
              </div>
            </div>
          )}

          {selectedClip?.type === 'automation' && (
            <div className="mt-3 space-y-3">
              <label className="block text-[9px] text-white/60">TARGET
                <select aria-label="Automation target" value={selectedClip.target} onChange={(event) => updateSelected((clip) => clip.type === 'automation' ? { ...clip, target: event.target.value as AutomationTarget } : clip)} className="mt-1 w-full border border-white bg-black px-2 py-2 text-[10px]">
                  {Object.entries(TARGET_LABELS).map(([target, label]) => <option key={target} value={target}>{label}</option>)}
                </select>
              </label>
              {selectedClip.points.map((point, index) => (
                <label key={index} className="block text-[9px] text-white/60">
                  POINT {index + 1} · {point.timeOffsetSec.toFixed(2)}s · {point.value.toFixed(2)}
                  <input aria-label={`Automation point ${index + 1} value`} type="range" min={selectedClip.target === 'vectorScale' ? 0.25 : 0} max={selectedClip.target === 'vectorScale' ? 2 : 1} step="0.01" value={point.value} onChange={(event) => updateSelected((clip) => clip.type === 'automation' ? { ...clip, points: clip.points.map((item, pointIndex) => pointIndex === index ? { ...item, value: Number(event.target.value) } : item) } : clip)} className="w-full accent-[#ff0000]" />
                  <select aria-label={`Automation point ${index + 1} curve`} value={point.curve} onChange={(event) => updateSelected((clip) => clip.type === 'automation' ? { ...clip, points: clip.points.map((item, pointIndex) => pointIndex === index ? { ...item, curve: event.target.value as typeof item.curve } : item) } : clip)} className="border border-white bg-black px-2 py-1">
                    <option value="linear">Linear</option><option value="ease">Ease</option><option value="step">Step</option>
                  </select>
                </label>
              ))}
              <button type="button" onClick={() => {
                const offset = Math.max(0, Math.min(selectedClip.durationSec, playhead - selectedClip.startSec));
                const idPoint = { timeOffsetSec: offset, value: selectedClip.points[0]?.value ?? 0.5, curve: 'linear' as const };
                updateSelected((clip) => clip.type === 'automation' ? { ...clip, points: [...clip.points, idPoint].sort((a, b) => a.timeOffsetSec - b.timeOffsetSec).slice(0, 256) } : clip);
              }} className="border border-white px-2 py-1.5 font-mono text-[8px]">ADD POINT AT PLAYHEAD</button>
              <button type="button" onClick={() => setShowAutomationHelp((shown) => !shown)} className="text-[9px] text-[#ff0000] underline">Automation help</button>
              {showAutomationHelp && <p className="text-[9px] leading-relaxed text-white/55">Each point is relative to the clip start. Linear, eased and stepped segments resolve in both the live preview and MP4 export.</p>}
            </div>
          )}

          {selectedClip?.type === 'choreography' && (
            <div className="mt-3 space-y-2 text-[10px]">
              <p>PHRASE · <span className="text-[#54a78d]">{selectedClip.phraseKind.toUpperCase()}</span></p>
              <p>INTENSITY · {Math.round(selectedClip.intensity * 100)}%</p>
              <p>TENSION · {Math.round(selectedClip.tension * 100)}%</p>
              <p className="text-white/50">Generated from the analyzed phrase structure. Regenerate to refresh all generated choreography lanes; user-authored automation is retained.</p>
            </div>
          )}

          {selectedClip?.type === 'audio' && (
            <div className="mt-3 text-[10px] text-white/60">SOURCE AUDIO IS LOCKED. Use the source panel to replace the soundtrack. This lane anchors the edit timeline and is embedded in .schemata projects when the project is saved.</div>
          )}
        </aside>
      </div>
    </section>
  );
};
