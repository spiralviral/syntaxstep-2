/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pause, Play, Square } from 'lucide-react';
import { SyntaxstepAudioEngine } from './audio/engine';
import { CanvasStage } from './components/CanvasStage';
import { ReferencesView } from './components/ReferencesView';
import { SequencerView } from './components/SequencerView';
import { StageMatrixRack, StageSideRack } from './components/StageDeck';
import { SynthesisView } from './components/SynthesisView';
import { SeedComparisonView } from './components/SeedComparisonView';
import { ProjectToolbar } from './components/ProjectToolbar';
import { StudioHeader } from './components/StudioHeader';
import { ShortsWorkflow } from './components/ShortsWorkflow';
import { DiscoveryView } from './components/DiscoveryView';
import { VideoEditor } from './components/VideoEditor';
import type { StudioMode } from './components/StudioSwitcher';
import { ResizeHandle } from './components/ResizeHandle';
import { TrackDeck } from './components/TrackDeck';
import { audioOwnership } from './benchmark/playback/AudioOwnership';
import {
  BUILTIN_PRESETS,
  applySeedToPatch,
  clonePatch,
} from './data/presets';
import { useTrackController } from './hooks/useTrackController';
import { useGeneratedComposition } from './hooks/useGeneratedComposition';
import { useStudioProjectIO } from './hooks/useStudioProjectIO';
import { useStudioKeyboardShortcuts } from './hooks/useStudioKeyboardShortcuts';
import { useOutputFolder } from './hooks/useOutputFolder';
import { useAudioMeter } from './hooks/useAudioMeter';
import { AppView, ChannelId, ExportSettings, StudioPatch, VisualMode } from './types';
import { generateSeedCode } from './utils/prng';
import { normalizePatch } from './utils/normalizePatch';
import { useStudioSession } from './hooks/useStudioSession';
import { SIDE_WIDTH_MAX, SIDE_WIDTH_MIN, useLayoutSizes } from './hooks/useLayoutSizes';
import { useVideoEditorSession } from './hooks/useVideoEditorSession';

export default function App() {
  const [view, setView] = useState<AppView>('stage');
  const [studio, setStudio] = useState<StudioMode>('video');
  const {
    patch,
    setPatch,
    customPresets,
    setCustomPresets,
    bpmLocked,
    setBpmLocked,
    toggleBpmLock: handleToggleBpmLock,
    genreLocked,
    toggleGenreLock: handleToggleGenreLock,
  } = useStudioSession();
  const [seedInput, setSeedInput] = useState(patch.seed);
  const [currentStep, setCurrentStep] = useState(-1);
  const outputMeter = useAudioMeter();
  const layout = useLayoutSizes();

  const engineRef = useRef<SyntaxstepAudioEngine | null>(null);
  if (!engineRef.current) engineRef.current = new SyntaxstepAudioEngine(patch);

  const syncPatchBpm = useCallback((bpm: number) => {
    setPatch((prev) => ({ ...prev, bpm: Math.max(40, Math.min(240, bpm)) }));
  }, []);

  const lockBpm = useCallback(() => setBpmLocked(true), []);

  const composition = useGeneratedComposition({ audioEngine: engineRef.current!, patch, bpmLocked });
  const editor = useVideoEditorSession(patch);
  const track = useTrackController({
    engineRef,
    compositionPlayerRef: composition.playerRef,
    initialSourceMode: 'track',
  });

  useEffect(() => {
    const generated = composition.state.info;
    if (composition.state.status !== 'ready' || !generated || bpmLocked) return;
    if (patch.bpm !== generated.bpm) {
      setPatch((previous) => ({ ...previous, bpm: generated.bpm }));
    }
  }, [composition.state.status, composition.state.info?.bpm, bpmLocked, patch.bpm, setPatch]);

  useEffect(() => {
    if (track.sourceMode === 'composition' && composition.state.status !== 'ready') {
      track.stopPlayback();
    }
  }, [track.sourceMode, composition.state.status, track.stopPlayback]);

  const handleStudioChange = useCallback((next: StudioMode) => {
    setStudio(next);
    setView('stage');
    track.handleSourceModeChange(next === 'video' ? 'track' : 'composition');
  }, [track.handleSourceModeChange]);

  const handleViewChange = useCallback((next: AppView) => {
    if (studio === 'video' && next === 'shorts') {
      setPatch((previous) => ({
        ...previous,
        exportConfig: {
          ...previous.exportConfig,
          resolution: '1080p',
          aspectRatio: '9:16',
          durationSec: 15,
        },
      }));
    }
    setView(next);
  }, [studio]);

  useEffect(() => {
    if (track.trackAnalysis) editor.attachSourceAudio(track.trackAnalysis.durationSec);
  }, [track.trackAnalysis, editor.attachSourceAudio]);

  const visualAudioPlayer = track.sourceMode === 'composition'
    ? composition.playerRef.current!
    : track.trackPlayerRef.current!;

  const allPresets = useMemo(
    () => [...BUILTIN_PRESETS, ...customPresets],
    [customPresets]
  );

  const outputFolder = useOutputFolder();

  const {
    handleSaveProjectFile,
    handleLoadProjectFile,
  } = useStudioProjectIO({
    patch,
    customPresets,
    bpmLocked,
    editorTimeline: editor.timeline,
    track,
    engineRef,
    saveBlob: outputFolder.saveBlob,
    setPatch,
    setCustomPresets,
    setBpmLocked,
    setEditorTimeline: editor.setTimeline,
    setView,
  });

  useEffect(() => {
    setSeedInput(patch.seed);
  }, [patch.seed]);

  useEffect(() => {
    const engine = engineRef.current!;
    engine.setCallbacks({
      onStepChange: (step) => setCurrentStep(step),
      onTuringMutate: (ch, step) => {
        setPatch((prev) => {
          const next = prev.patterns[ch].map((c) => ({ ...c }));
          if (next[step]) next[step].active = !next[step].active;
          return { ...prev, patterns: { ...prev.patterns, [ch]: next } };
        });
      },
    });
  }, []);

  useEffect(() => {
    engineRef.current?.updatePatch(patch);
  }, [patch]);

  useEffect(() => {
    return () => engineRef.current?.dispose();
  }, []);

  useEffect(() => {
    return audioOwnership.register('studio', () => {
      track.pausePlayback();
    });
  }, [track.pausePlayback]);

  useEffect(() => {
    if (track.isPlaying || track.isTrackPlaying) {
      audioOwnership.claim('studio');
    } else if (audioOwnership.getOwner() === 'studio') {
      audioOwnership.release('studio');
    }
  }, [track.isPlaying, track.isTrackPlaying]);

  const handlePatchChange = useCallback(
    (updater: (prev: StudioPatch) => StudioPatch) => setPatch((prev) => updater(prev)),
    []
  );

  const handleVisualChange = useCallback(
    (updates: Partial<StudioPatch['visual']>) =>
      setPatch((prev) => ({ ...prev, visual: { ...prev.visual, ...updates } })),
    []
  );

  const handleExportConfigChange = useCallback(
    (updates: Partial<ExportSettings>) =>
      setPatch((prev) => ({
        ...prev,
        exportConfig: { ...prev.exportConfig, ...updates },
      })),
    []
  );

  const handleShortsExportConfigChange = useCallback(
    (updates: Partial<ExportSettings>) =>
      setPatch((prev) => ({
        ...prev,
        exportConfig: {
          ...prev.exportConfig,
          ...updates,
          aspectRatio: '9:16',
          durationSec: 15,
        },
      })),
    []
  );

  const handleApplySeed = useCallback(
    (nextSeed: string) => {
      const clean = nextSeed.trim() || generateSeedCode();
      setPatch((prev) => applySeedToPatch(prev, clean, bpmLocked, genreLocked));
      setSeedInput(clean);
    },
    [bpmLocked, genreLocked]
  );

  const loadPreset = useCallback((preset: StudioPatch) => {
    setPatch(normalizePatch(clonePatch(preset)));
  }, []);

  const handleLoadStudy = useCallback((presetId: string, visualMode: VisualMode) => {
    // A study is a synth preset. The transport controller stops track playback.
    track.startSynthForStudy();
    const found = BUILTIN_PRESETS.find((p) => p.id === presetId) ?? BUILTIN_PRESETS[0];
    const next = clonePatch(found);
    next.visual.mode = visualMode;
    setPatch(next);
    setView('stage');
  }, [track.startSynthForStudy]);

  const handleSavePreset = useCallback(
    (name: string) => {
      const saved: StudioPatch = {
        ...clonePatch(patch),
        id: `custom-${Date.now()}`,
        name,
        subtitle: `${patch.seed} · ${patch.bpm} BPM · ${patch.exportConfig.aspectRatio}`,
        sourceLabel: 'User Preset',
        isCustom: true,
      };
      setCustomPresets((prev) => [...prev, saved]);
      setPatch(saved);
    },
    [patch]
  );

  const handleDeleteCustomPreset = useCallback((id: string) => {
    setCustomPresets((prev) => prev.filter((p) => p.id !== id));
  }, []);

  const handleDiscoverLoadPreset = useCallback((preset: StudioPatch) => {
    handleStudioChange('music');
    loadPreset(preset);
  }, [handleStudioChange, loadPreset]);

  const handleDiscoverVisualSelect = useCallback((mode: VisualMode) => {
    setPatch((previous) => ({ ...previous, visual: { ...previous.visual, mode } }));
  }, []);

  const handleAudition = useCallback((channel: ChannelId, ratioIndex = 0) => {
    engineRef.current?.audition(channel, ratioIndex);
  }, []);

  useStudioKeyboardShortcuts({
    togglePlay: track.togglePlay,
    onVisualChange: handleVisualChange,
    onApplySeed: handleApplySeed,
    inverted: patch.visual.inverted,
    visualMode: patch.visual.mode,
  });

  const isStage = studio === 'music' && view === 'stage';
  const isVideoStudio = studio === 'video';
  const isShortsWorkflow = isVideoStudio && view === 'shorts';
  const isDiscover = view === 'discover';
  const isEditor = isVideoStudio && view === 'editor';
  const showStageWorkspace = !isDiscover && (isStage || isVideoStudio);

  return (
    <div className="vintage-console bg-[#000000] text-[#ffffff] flex flex-col min-h-screen">
      <StudioHeader studio={studio} onStudioChange={handleStudioChange} view={view} onViewChange={handleViewChange}>
        <ProjectToolbar folderName={outputFolder.folderName} supportsFolderPicker={outputFolder.supportsFolderPicker}
          onChooseFolder={outputFolder.chooseFolder} onSaveProject={handleSaveProjectFile} onLoadProject={handleLoadProjectFile} />
        <div className="vintage-console__transport flex items-center gap-1 shrink-0 border border-white p-1" role="group" aria-label="Audio transport">
          <button type="button" onClick={track.playPlayback}
            disabled={(track.sourceMode === 'track' && !track.trackAnalysis) || (track.sourceMode === 'composition' && composition.state.status !== 'ready')}
            title={track.sourceMode === 'composition' ? 'Play or resume the complete generated arrangement.' : 'Play or resume the selected audio source.'}
            aria-label="Play audio" className="inline-flex items-center gap-1.5 px-3 py-2 text-[10px] font-mono font-bold border border-white bg-white text-black hover:bg-[#ff0000] hover:border-[#ff0000] hover:text-white disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer transition-colors">
            <Play className="w-3.5 h-3.5 fill-current" /><span>PLAY</span>
          </button>
          <button type="button" onClick={track.pausePlayback} disabled={!track.isPlaying}
            title="Pause playback. Play resumes from the current position." aria-label="Pause audio"
            className="inline-flex items-center gap-1.5 px-3 py-2 text-[10px] font-mono font-bold border border-white bg-black text-white hover:bg-[#ff0000] hover:border-[#ff0000] disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer transition-colors">
            <Pause className="w-3.5 h-3.5 fill-current" /><span>PAUSE</span>
          </button>
          <button type="button" onClick={track.stopPlayback} title="Stop all audio and return the active playhead to the beginning."
            aria-label="Stop audio" className="inline-flex items-center gap-1.5 px-3 py-2 text-[10px] font-mono font-bold border border-white bg-black text-white hover:bg-[#ff0000] hover:border-[#ff0000] cursor-pointer transition-colors">
            <Square className="w-3.5 h-3.5 fill-current" /><span>STOP</span>
          </button>
        </div>
      </StudioHeader>

      <main
        className={`vintage-console__main flex-1 min-h-0 w-full ${
          showStageWorkspace
            ? (isEditor ? 'overflow-visible flex flex-col' : 'overflow-visible lg:h-[calc(100dvh-56px)] lg:min-h-0 lg:overflow-hidden flex flex-col')
            : isDiscover
            ? 'max-w-[1600px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-6'
            : 'max-w-[1440px] mx-auto px-6 lg:px-8 pb-12'
        }`}
      >
        {isDiscover && (
          <DiscoveryView
            patch={patch}
            allPresets={allPresets}
            onLoadPreset={handleDiscoverLoadPreset}
            onDeleteCustomPreset={handleDeleteCustomPreset}
            onSelectVisual={handleDiscoverVisualSelect}
          />
        )}

        {showStageWorkspace && (
          <div
            className={`flex-1 min-h-0 ${isEditor ? 'shrink-0 lg:h-[470px]' : 'lg:overflow-hidden'} grid grid-cols-1 ${isVideoStudio ? "lg:grid-cols-[minmax(0,1fr)_minmax(300px,380px)]" : "lg:grid-cols-[minmax(0,1fr)_10px_var(--side-rack-width)]"}`}
            style={{ ['--side-rack-width' as string]: `${layout.sizes.sideWidth}px` }}
          >
            {/* Left Console: Full-Height Visualizer + Vintage Export/Toggle Strip + 6-Ch Fader Matrix */}
            <div className="vintage-console__left min-w-0 min-h-0 lg:h-full flex flex-col overflow-y-auto border-b lg:border-b-0 lg:border-r border-[#ffffff]">
              {isShortsWorkflow && (
                <ShortsWorkflow
                  trackName={track.trackAnalysis?.fileName ?? null}
                  trackDurationSec={track.trackAnalysis?.durationSec ?? null}
                  isAnalyzing={track.isAnalyzing}
                  visualStyle={String(patch.visual.mode)}
                />
              )}
              <CanvasStage
                audioEngine={engineRef.current!}
                trackPlayer={visualAudioPlayer}
                sourceMode={track.sourceMode}
                trackDurationSec={track.sourceMode === 'composition' ? composition.state.info?.durationSec : track.trackAnalysis?.durationSec}
                patch={patch}
                currentStep={currentStep}
                isPlaying={track.isPlaying || track.isTrackPlaying}
                shortsMode={isShortsWorkflow}
                editorTimeline={isEditor ? editor.timeline : undefined}
                fillHeight
                onStartAudioForExport={track.startAudioForExport}
                onSaveFile={outputFolder.saveBlob}
                outputFolderName={outputFolder.folderName}
                onVisualChange={handleVisualChange}
                onExportConfigChange={isShortsWorkflow ? handleShortsExportConfigChange : handleExportConfigChange}
                onMeterFrame={outputMeter.publish}
                meterRms={outputMeter.levels.rms}
                meterPeak={outputMeter.levels.peak}
                stageLayout={{
                  height: layout.sizes.stageHeight,
                  scale: layout.sizes.stageScale,
                  onHeightChange: layout.setStageHeight,
                  onHeightReset: layout.resetStageHeight,
                  onScaleChange: layout.setStageScale,
                  onScaleReset: layout.resetStageScale,
                }}
              />
              {studio === 'music' && <StageMatrixRack patch={patch} currentStep={currentStep}
                onPatchChange={handlePatchChange} onAudition={handleAudition} onNavigate={setView} />}
            </div>

            {studio === 'music' && <ResizeHandle orientation="vertical" invert label="Resize right control rack width"
              value={layout.sizes.sideWidth} min={SIDE_WIDTH_MIN} max={SIDE_WIDTH_MAX}
              readout={`${layout.sizes.sideWidth}PX`} onResize={layout.setSideWidth}
              onReset={layout.resetSideWidth} className="hidden lg:flex" />}

            {/* Right Hardware Rack: Track Analyzer + Seed/Lock + 4 Rotary Knobs + Studies */}
            <aside className="vintage-console__side min-w-0 min-h-0 lg:h-full flex flex-col overflow-y-auto lg:overflow-y-auto">
              <TrackDeck
                sourceMode={track.sourceMode}
                trackPlayer={track.trackPlayerRef.current!}
                analysis={track.trackAnalysis}
                trackSettings={track.trackSettings}
                patch={patch}
                bpmLocked={bpmLocked}
                onUpdateTempoMap={track.handleUpdateTempoMap}
                onPatchChange={handlePatchChange}
                onVisualChange={handleVisualChange}
                isTrackPlaying={track.isTrackPlaying}
                isCompositionPlaying={track.isCompositionPlaying}
                compositionPositionSec={track.compositionPositionSec}
                composition={composition.state}
                onSeekComposition={track.handleSeekComposition}
                isAnalyzing={track.isAnalyzing}
                analysisProgress={track.analysisProgress}
                analysisStage={track.analysisStage}
                trackError={track.trackError}
                compact
                videoMode={isVideoStudio}
                onSourceModeChange={track.handleSourceModeChange}
                onUploadFile={track.handleUploadFile}
                onCancelAnalysis={track.handleCancelAnalysis}
                onToggleTrackPlay={track.handleToggleTrackPlay}
                onStopTrack={track.handleStopTrack}
                onClearTrack={track.handleClearTrack}
                onSeekTrack={track.handleSeekTrack}
                onUpdateTrackSettings={track.handleUpdateTrackSettings}
                onSyncPatchBpm={syncPatchBpm}
                onLockBpm={lockBpm}
              />
              {studio === 'music' && <StageSideRack patch={patch} allPresets={allPresets} seedInput={seedInput}
                bpmLocked={bpmLocked} genreLocked={genreLocked} onToggleBpmLock={handleToggleBpmLock}
                onToggleGenreLock={handleToggleGenreLock} onSeedInputChange={setSeedInput} onApplySeed={handleApplySeed}
                onLoadPreset={loadPreset} onDeleteCustomPreset={handleDeleteCustomPreset} onVisualChange={handleVisualChange} />}
            </aside>
          </div>
        )}

        {isEditor && <VideoEditor timeline={editor.timeline} patch={patch} analysis={track.trackAnalysis}
          currentTimeSec={track.trackPlayerRef.current?.getCurrentTime() ?? 0} getCurrentTime={() => track.trackPlayerRef.current?.getCurrentTime() ?? 0}
          isPlaying={track.isTrackPlaying} hasAudio={Boolean(track.trackAnalysis)} onTimelineChange={editor.setTimeline}
          onSeek={track.handleSeekTrack} onPlay={track.playPlayback} onPause={track.pausePlayback}
          onSetExportDuration={(durationSec) => setPatch((previous) => ({ ...previous, exportConfig: { ...previous.exportConfig, durationSec } }))} />}

        {studio === 'music' && view === 'sequencer' && (
          <SequencerView
            patch={patch} allPresets={allPresets} currentStep={currentStep}
            bpmLocked={bpmLocked} genreLocked={genreLocked}
            onToggleBpmLock={handleToggleBpmLock} onToggleGenreLock={handleToggleGenreLock}
            onPatchChange={handlePatchChange} onApplySeed={handleApplySeed}
            onLoadPreset={loadPreset} onDeleteCustomPreset={handleDeleteCustomPreset}
            onAudition={handleAudition} onSavePreset={handleSavePreset}
          />
        )}

        {studio === 'music' && view === 'synthesis' && (
          <div className="pt-5 space-y-6">
            <CanvasStage
              audioEngine={engineRef.current!}
              trackPlayer={visualAudioPlayer}
              sourceMode={track.sourceMode}
              trackDurationSec={track.sourceMode === 'composition' ? composition.state.info?.durationSec : track.trackAnalysis?.durationSec}
              patch={patch}
              currentStep={currentStep}
              isPlaying={track.isPlaying || track.isTrackPlaying}
              compact
              onStartAudioForExport={track.startAudioForExport}
              onSaveFile={outputFolder.saveBlob}
              outputFolderName={outputFolder.folderName}
              onVisualChange={handleVisualChange}
              onExportConfigChange={handleExportConfigChange}
              stageLayout={{
                height: layout.sizes.compactStageHeight,
                scale: layout.sizes.stageScale,
                onHeightChange: layout.setCompactStageHeight,
                onHeightReset: layout.resetCompactStageHeight,
                onScaleChange: layout.setStageScale,
                onScaleReset: layout.resetStageScale,
              }}
            />
            <SynthesisView
              patch={patch}
              onPatchChange={handlePatchChange}
              onAudition={handleAudition}
            />
          </div>
        )}

        {studio === 'music' && view === 'compare' && <SeedComparisonView />}

        {studio === 'music' && view === 'references' && <ReferencesView onLoadStudy={handleLoadStudy} />}
      </main>

      <footer
        className={`border-t border-[#ffffff] px-6 lg:px-8 py-4 text-xs text-[#ffffff] flex-wrap items-center justify-between gap-4 ${
          showStageWorkspace ? 'flex lg:hidden' : 'flex'
        }`}
      >
        <span>{isDiscover ? 'DISCOVER · VISUAL STYLES & COMPOSITIONS' : isEditor ? 'VIDEO STUDIO · TIMELINE EDITOR & CHOREOGRAPHY' : isShortsWorkflow ? 'VIDEO STUDIO · 15-SECOND SHORTS / REELS' : studio === 'video' ? 'VIDEO STUDIO · AUDIO-REACTIVE VISUALS & VIDEO EXPORT' : 'MUSIC STUDIO · 10-CHANNEL AUDIOVISUAL SYNTHESIS'}</span>
        {studio === 'music' && <button type="button" onClick={() => setView('references')} className="text-[#ff0000] hover:text-white cursor-pointer">50 source repositories</button>}
      </footer>
    </div>
  );
}
