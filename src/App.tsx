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
import { ProjectToolbar } from './components/ProjectToolbar';
import { ResizeHandle } from './components/ResizeHandle';
import { TrackDeck } from './components/TrackDeck';
import {
  BUILTIN_PRESETS,
  applySeedToPatch,
  clonePatch,
} from './data/presets';
import { useTrackController } from './hooks/useTrackController';
import { useOutputFolder } from './hooks/useOutputFolder';
import { useAudioMeter } from './hooks/useAudioMeter';
import { AppView, ChannelId, ExportSettings, StudioPatch, VisualMode } from './types';
import { generateSeedCode } from './utils/prng';
import {
  createEmbeddedTrackAsset,
  createSchemataProject,
  restoreEmbeddedTrackAsset,
  serializeSchemataProject,
} from './utils/schemataProject';
import type { SchemataProject } from './utils/schemataProject';
import { normalizePatch } from './utils/normalizePatch';
import { useStudioSession } from './hooks/useStudioSession';
import { SIDE_WIDTH_MAX, SIDE_WIDTH_MIN, useLayoutSizes } from './hooks/useLayoutSizes';
import { VISUAL_STYLES } from './visuals/catalog';

const NAV_ITEMS: { id: AppView; label: string }[] = [
  { id: 'stage', label: 'Stage' },
  { id: 'sequencer', label: 'Sequencer' },
  { id: 'synthesis', label: 'Synthesis' },
  { id: 'references', label: 'References' },
];


export default function App() {
  const [view, setView] = useState<AppView>('stage');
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

  const track = useTrackController({ engineRef });

  const allPresets = useMemo(
    () => [...BUILTIN_PRESETS, ...customPresets],
    [customPresets]
  );

  const outputFolder = useOutputFolder();

  const handleSaveProjectFile = useCallback(async () => {
    const trackAsset = track.trackFile && track.trackAnalysis
      ? await createEmbeddedTrackAsset(track.trackFile, track.trackAnalysis)
      : undefined;
    const project = createSchemataProject({
      patch: clonePatch(patch),
      customPresets: customPresets.map(clonePatch),
      bpmLocked,
      trackSettings: { ...track.trackSettings },
      ...(trackAsset ? { trackAsset } : {}),
    });
    const content = serializeSchemataProject(project);
    const blob = new Blob([content], { type: 'application/vnd.schemata+json' });
    const stem = patch.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'untitled';
    return outputFolder.saveBlob(blob, `${stem}.schemata`);
  }, [patch, customPresets, bpmLocked, track.trackSettings, track.trackFile, track.trackAnalysis, outputFolder.saveBlob]);

  const handleLoadProjectFile = useCallback(async (projectFile: SchemataProject) => {
    engineRef.current?.stop();
    track.handleClearTrack();
    setCustomPresets(projectFile.project.customPresets.map(normalizePatch));
    setPatch(normalizePatch(projectFile.project.patch));
    setBpmLocked(projectFile.project.bpmLocked);
    track.handleUpdateTrackSettings(projectFile.project.trackSettings);
    setView('stage');

    if (projectFile.project.trackAsset) {
      const restored = restoreEmbeddedTrackAsset(projectFile.project.trackAsset);
      await track.handleRestoreTrack(restored.file, restored.analysis);
    }
  }, [track.handleClearTrack, track.handleUpdateTrackSettings, track.handleRestoreTrack]);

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

  const handleAudition = useCallback((channel: ChannelId, ratioIndex = 0) => {
    engineRef.current?.audition(channel, ratioIndex);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      const tag = el?.tagName;
      const interactive = el?.closest('input, textarea, select, button, a, [role="button"], [role="switch"], [role="slider"], [role="checkbox"], [role="radio"], [contenteditable="true"], [tabindex]:not([tabindex="-1"])');
      if (interactive || el?.isContentEditable || tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (e.code === 'Space') {
        if (tag === 'BUTTON' || tag === 'A' || el?.getAttribute('role') === 'button') return;
        e.preventDefault();
        track.togglePlay();
      } else if (e.key === 'i' || e.key === 'I') {
        handleVisualChange({ inverted: !patch.visual.inverted });
      } else if (e.key === 'r' || e.key === 'R') {
        handleApplySeed(generateSeedCode());
      } else if (e.key === '1') handleVisualChange({ mode: 'composite' });
      else if (e.key === '2') handleVisualChange({ mode: 'barcode' });
      else if (e.key === '3') handleVisualChange({ mode: 'vector' });
      else if (e.key === '4') handleVisualChange({ mode: 'helix' });
      else if (e.key === '5') handleVisualChange({ mode: 'automata' });
      else if (e.key === '6') handleVisualChange({ mode: 'spectrogram' });
      else if (e.key === '[') {
        const idx = VISUAL_STYLES.findIndex((st) => st.id === patch.visual.mode);
        handleVisualChange({ mode: VISUAL_STYLES[(idx - 1 + VISUAL_STYLES.length) % VISUAL_STYLES.length].id });
      } else if (e.key === ']') {
        const idx = VISUAL_STYLES.findIndex((st) => st.id === patch.visual.mode);
        handleVisualChange({ mode: VISUAL_STYLES[(idx + 1) % VISUAL_STYLES.length].id });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [track.togglePlay, handleVisualChange, handleApplySeed, patch.visual.inverted, patch.visual.mode]);

  const isStage = view === 'stage';

  return (
    <div
      className={`vintage-console bg-[#000000] text-[#ffffff] flex flex-col ${
        isStage ? 'min-h-screen' : 'min-h-screen'
      }`}
    >
      {/* Strict 3-Zone Top Bar — pure black, white, red */}
      <header className="vintage-console__header sticky top-0 z-30 min-h-11 shrink-0 px-3 sm:px-4 lg:px-5 py-2 border-b border-[#ffffff] bg-[#000000] flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
        <a
          href="#stage"
          onClick={(e) => {
            e.preventDefault();
            setView('stage');
          }}
          className="text-lg font-bold tracking-tight text-[#ffffff] whitespace-nowrap shrink-0"
        >
          SYNTAXSTEP
        </a>

        <nav className="flex items-center gap-6 overflow-x-auto" aria-label="Studio views">
          {NAV_ITEMS.map((item) => {
            const active = view === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => setView(item.id)}
                className={`text-sm font-medium whitespace-nowrap shrink-0 pb-0.5 border-b transition-colors cursor-pointer ${
                  active
                    ? 'text-[#ff0000] border-[#ff0000] font-semibold'
                    : 'text-[#ffffff] border-transparent hover:text-[#ff0000]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

                <ProjectToolbar
          folderName={outputFolder.folderName}
          supportsFolderPicker={outputFolder.supportsFolderPicker}
          onChooseFolder={outputFolder.chooseFolder}
          onSaveProject={handleSaveProjectFile}
          onLoadProject={handleLoadProjectFile}
        />

        <div className="vintage-console__transport flex items-center gap-1 shrink-0 border border-[#ffffff] p-1" role="group" aria-label="Audio transport">
          <button
            type="button"
            onClick={track.playPlayback}
            disabled={track.sourceMode === 'track' && !track.trackAnalysis}
            title="Play or resume the selected audio source."
            aria-label="Play audio"
            className="inline-flex items-center gap-1.5 px-3 py-2 text-[10px] font-mono font-bold border border-[#ffffff] bg-[#ffffff] text-[#000000] hover:bg-[#ff0000] hover:border-[#ff0000] hover:text-[#ffffff] disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer transition-colors"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            <span>PLAY</span>
          </button>
          <button
            type="button"
            onClick={track.pausePlayback}
            disabled={!track.isPlaying}
            title="Pause playback. Play resumes from the current position."
            aria-label="Pause audio"
            className="inline-flex items-center gap-1.5 px-3 py-2 text-[10px] font-mono font-bold border border-[#ffffff] bg-[#000000] text-[#ffffff] hover:bg-[#ff0000] hover:border-[#ff0000] disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer transition-colors"
          >
            <Pause className="w-3.5 h-3.5 fill-current" />
            <span>PAUSE</span>
          </button>
          <button
            type="button"
            onClick={track.stopPlayback}
            title="Stop all audio and return the uploaded track to its beginning."
            aria-label="Stop audio"
            className="inline-flex items-center gap-1.5 px-3 py-2 text-[10px] font-mono font-bold border border-[#ffffff] bg-[#000000] text-[#ffffff] hover:bg-[#ff0000] hover:border-[#ff0000] cursor-pointer transition-colors"
          >
            <Square className="w-3.5 h-3.5 fill-current" />
            <span>STOP</span>
          </button>
        </div>
      </header>

      <main
        className={`vintage-console__main flex-1 min-h-0 w-full ${
          isStage
            ? 'overflow-visible lg:h-[calc(100dvh-56px)] lg:min-h-0 lg:overflow-hidden flex flex-col'
            : 'max-w-[1440px] mx-auto px-6 lg:px-8 pb-12'
        }`}
      >
        {isStage && (
          <div
            className="flex-1 min-h-0 lg:overflow-hidden grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_10px_var(--side-rack-width)]"
            style={{ ['--side-rack-width' as string]: `${layout.sizes.sideWidth}px` }}
          >
            {/* Left Console: Full-Height Visualizer + Vintage Export/Toggle Strip + 6-Ch Fader Matrix */}
            <div className="vintage-console__left min-w-0 min-h-0 lg:h-full flex flex-col overflow-y-auto border-b lg:border-b-0 lg:border-r border-[#ffffff]">
              <CanvasStage
                audioEngine={engineRef.current!}
                trackPlayer={track.trackPlayerRef.current!}
                sourceMode={track.sourceMode}
                trackDurationSec={track.trackAnalysis?.durationSec}
                patch={patch}
                currentStep={currentStep}
                isPlaying={track.isPlaying || track.isTrackPlaying}
                fillHeight
                onStartAudioForExport={track.startAudioForExport}
                onSaveFile={outputFolder.saveBlob}
                outputFolderName={outputFolder.folderName}
                onVisualChange={handleVisualChange}
                onExportConfigChange={handleExportConfigChange}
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
              <StageMatrixRack
                patch={patch}
                currentStep={currentStep}
                onPatchChange={handlePatchChange}
                onAudition={handleAudition}
                onNavigate={setView}
              />
            </div>

            <ResizeHandle
              orientation="vertical"
              invert
              label="Resize right control rack width"
              value={layout.sizes.sideWidth}
              min={SIDE_WIDTH_MIN}
              max={SIDE_WIDTH_MAX}
              readout={`${layout.sizes.sideWidth}PX`}
              onResize={layout.setSideWidth}
              onReset={layout.resetSideWidth}
              className="hidden lg:flex"
            />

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
                isAnalyzing={track.isAnalyzing}
                analysisProgress={track.analysisProgress}
                analysisStage={track.analysisStage}
                trackError={track.trackError}
                compact
                onSourceModeChange={track.handleSourceModeChange}
                onUploadFile={track.handleUploadFile}
                onCancelAnalysis={track.handleCancelAnalysis}
                onToggleTrackPlay={track.handleToggleTrackPlay}
                onStopTrack={track.handleStopTrack}
                onClearTrack={track.handleClearTrack}
                onSeekTrack={track.handleSeekTrack}
                onUpdateTrackSettings={track.handleUpdateTrackSettings}
                onSyncPatchBpm={syncPatchBpm}
              />
              <StageSideRack
                patch={patch}
                allPresets={allPresets}
                seedInput={seedInput}
                bpmLocked={bpmLocked}
                genreLocked={genreLocked}
                onToggleBpmLock={handleToggleBpmLock}
                onToggleGenreLock={handleToggleGenreLock}
                onSeedInputChange={setSeedInput}
                onApplySeed={handleApplySeed}
                onLoadPreset={loadPreset}
                onDeleteCustomPreset={handleDeleteCustomPreset}
              />
            </aside>
          </div>
        )}

        {view === 'sequencer' && (
          <SequencerView
            patch={patch}
            currentStep={currentStep}
            bpmLocked={bpmLocked}
            genreLocked={genreLocked}
            onToggleBpmLock={handleToggleBpmLock}
            onToggleGenreLock={handleToggleGenreLock}
            onPatchChange={handlePatchChange}
            onApplySeed={handleApplySeed}
            onAudition={handleAudition}
            onSavePreset={handleSavePreset}
          />
        )}

        {view === 'synthesis' && (
          <div className="pt-5 space-y-6">
            <CanvasStage
              audioEngine={engineRef.current!}
              trackPlayer={track.trackPlayerRef.current!}
              sourceMode={track.sourceMode}
              trackDurationSec={track.trackAnalysis?.durationSec}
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

        {view === 'references' && <ReferencesView onLoadStudy={handleLoadStudy} />}
      </main>

      <footer
        className={`border-t border-[#ffffff] px-6 lg:px-8 py-4 text-xs text-[#ffffff] flex-wrap items-center justify-between gap-4 ${
          isStage ? 'flex lg:hidden' : 'flex'
        }`}
      >
        <span>SYNTAXSTEP · 10-channel audiovisual synthesizer, 707/808/909/404 kits &amp; 4K 60fps studio</span>
        <button
          type="button"
          onClick={() => setView('references')}
          className="text-[#ff0000] hover:text-[#ffffff] cursor-pointer"
        >
          50 source repositories
        </button>
      </footer>
    </div>
  );
}
