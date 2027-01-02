import React, { lazy, Suspense } from 'react';

function deferred(
  load: () => Promise<{ default: React.ComponentType<any> }>,
): React.FC<any> {
  const View = lazy(load);
  const DeferredView: React.FC<any> = (props) => (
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
