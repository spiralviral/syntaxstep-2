import type { ArrangementAutomation, SongSectionNode } from './types';

/**
 * Generates baseline arrangement automation tagged `owner: 'generated'` so
 * user-authored automation (`owner: 'user'`) can always take precedence.
 */
export function generateArrangementAutomation(
  sections: SongSectionNode[],
  barTicks: number
): ArrangementAutomation[] {
  const lanes: ArrangementAutomation[] = [];

  for (let i = 0; i < sections.length; i++) {
    const sec = sections[i];
    const startTick = sec.startBar * barTicks;
    const durationTicks = sec.bars * barTicks;

    if (sec.role === 'introduction') {
      lanes.push({
        id: `auto-intro-filter-${i}`,
        target: { partId: 'chords', parameter: 'filterCutoff' },
        owner: 'generated',
        startTick,
        durationTicks,
        points: [
          { tickOffset: 0, value: 0.25, curve: 'ease' },
          { tickOffset: durationTicks, value: 0.72, curve: 'linear' },
        ],
      });
    } else if (sec.role === 'lift') {
      lanes.push({
        id: `auto-lift-filter-${i}`,
        target: { partId: 'arp', parameter: 'filterCutoff' },
        owner: 'generated',
        startTick,
        durationTicks,
        points: [
          { tickOffset: 0, value: 0.35, curve: 'ease' },
          { tickOffset: durationTicks, value: 0.96, curve: 'linear' },
        ],
      });
      lanes.push({
        id: `auto-lift-delay-${i}`,
        target: { partId: 'lead', parameter: 'delaySend' },
        owner: 'generated',
        startTick,
        durationTicks,
        points: [
          { tickOffset: 0, value: 0.18, curve: 'linear' },
          { tickOffset: Math.round(durationTicks * 0.85), value: 0.62, curve: 'ease' },
          { tickOffset: durationTicks, value: 0.18, curve: 'step' },
        ],
      });
    } else if (sec.role === 'breakdown') {
      lanes.push({
        id: `auto-break-pad-${i}`,
        target: { partId: 'chords', parameter: 'level' },
        owner: 'generated',
        startTick,
        durationTicks,
        points: [
          { tickOffset: 0, value: 0.48, curve: 'ease' },
          { tickOffset: Math.round(durationTicks * 0.6), value: 0.88, curve: 'linear' },
          { tickOffset: durationTicks, value: 0.65, curve: 'linear' },
        ],
      });
    } else if (sec.role === 'hook' || sec.role === 'climax') {
      lanes.push({
        id: `auto-drop-bass-${i}`,
        target: { partId: 'bass', parameter: 'level' },
        owner: 'generated',
        startTick,
        durationTicks,
        points: [
          { tickOffset: 0, value: sec.role === 'climax' ? 1.0 : 0.92, curve: 'step' },
          { tickOffset: durationTicks, value: sec.role === 'climax' ? 1.0 : 0.92, curve: 'linear' },
        ],
      });
    } else if (sec.role === 'outro') {
      lanes.push({
        id: `auto-outro-fade-${i}`,
        target: { partId: 'chords', parameter: 'filterCutoff' },
        owner: 'generated',
        startTick,
        durationTicks,
        points: [
          { tickOffset: 0, value: 0.72, curve: 'ease' },
          { tickOffset: durationTicks, value: 0.2, curve: 'linear' },
        ],
      });
    }
  }

  return lanes;
}

/** Merges generated automation with user-authored overrides (user always wins per target/range). */
export function mergeAutomationWithUserOverrides(
  generated: ArrangementAutomation[],
  userOwned: ArrangementAutomation[]
): ArrangementAutomation[] {
  const userTargets = new Set(userOwned.map((a) => `${a.target.partId}:${a.target.parameter}`));
  const filtered = generated.filter((g) => !userTargets.has(`${g.target.partId}:${g.target.parameter}`));
  return [...filtered, ...userOwned].sort((a, b) => a.startTick - b.startTick);
}
