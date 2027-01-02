import React, { lazy, Suspense } from 'react';

function deferred<P extends object>(
  load: () => Promise<{ default: React.ComponentType<P> }>,
): React.FC<P> {
  const View = lazy(load);
  const DeferredView: React.FC<P> = (props) => (
    <Suspense
      fallback={
        <div
          className="min-h-24 flex items-center justify-center border border-white bg-black font-mono text-[10px] tracking-widest text-white"
          role="status"
        >
          LOADING MODULE…
        </div>
      }
    >
      <View {...props} />
    </Suspense>
  );
  return DeferredView;
}

export const ReferencesView = deferred<
  React.ComponentProps<typeof import('./ReferencesView').ReferencesView>
>(async () => {
  const module = await import('./ReferencesView');
  return { default: module.ReferencesView };
});
export const SequencerView = deferred<
  React.ComponentProps<typeof import('./SequencerView').SequencerView>
>(async () => {
  const module = await import('./SequencerView');
  return { default: module.SequencerView };
});
export const SynthesisView = deferred<
  React.ComponentProps<typeof import('./SynthesisView').SynthesisView>
>(async () => {
  const module = await import('./SynthesisView');
  return { default: module.SynthesisView };
});
export const SeedComparisonView = deferred<
  React.ComponentProps<typeof import('./SeedComparisonView').SeedComparisonView>
>(async () => {
  const module = await import('./SeedComparisonView');
  return { default: module.SeedComparisonView };
});
export const ShortsWorkflow = deferred<
  React.ComponentProps<typeof import('./ShortsWorkflow').ShortsWorkflow>
>(async () => {
  const module = await import('./ShortsWorkflow');
  return { default: module.ShortsWorkflow };
});
export const DiscoveryView = deferred<
  React.ComponentProps<typeof import('./DiscoveryView').DiscoveryView>
>(async () => {
  const module = await import('./DiscoveryView');
  return { default: module.DiscoveryView };
});
export const VideoEditor = deferred<
  React.ComponentProps<typeof import('./VideoEditor').VideoEditor>
>(async () => {
  const module = await import('./VideoEditor');
  return { default: module.VideoEditor };
});
