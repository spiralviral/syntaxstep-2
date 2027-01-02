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

export const ReferencesView = deferred(() =>
  import('./ReferencesView').then(({ ReferencesView }) => ({ default: ReferencesView })),
);
export const SequencerView = deferred(() =>
  import('./SequencerView').then(({ SequencerView }) => ({ default: SequencerView })),
);
export const SynthesisView = deferred(() =>
  import('./SynthesisView').then(({ SynthesisView }) => ({ default: SynthesisView })),
);
export const SeedComparisonView = deferred(() =>
  import('./SeedComparisonView').then(({ SeedComparisonView }) => ({ default: SeedComparisonView })),
);
export const ShortsWorkflow = deferred(() =>
  import('./ShortsWorkflow').then(({ ShortsWorkflow }) => ({ default: ShortsWorkflow })),
);
export const DiscoveryView = deferred(() =>
  import('./DiscoveryView').then(({ DiscoveryView }) => ({ default: DiscoveryView })),
);
export const VideoEditor = deferred(() =>
  import('./VideoEditor').then(({ VideoEditor }) => ({ default: VideoEditor })),
);
